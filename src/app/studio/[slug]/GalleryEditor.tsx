"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ContentBlock, MediaAsset, TitleSize, VideoMode } from "@/lib/types";
import JustifiedGrid, { previewUrl } from "@/components/JustifiedGrid";
import VideoPlayer from "@/components/VideoPlayer";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  GridIcon,
  ImageIcon,
  PencilIcon,
  PlusIcon,
  RedoIcon,
  TypeIcon,
  UndoIcon,
  UploadIcon,
  VideoIcon,
} from "@/components/Icons";
import TextBlockEditor from "./TextBlockEditor";
import ReorderModal from "./ReorderModal";
import ManageImagesOverlay from "./ManageImagesOverlay";
import "./editor.css";

interface EditorMeta {
  slug: string;
  title: string;
  titleSize?: TitleSize;
  shootDate: string;
  heroAssetId: string | null;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
  disabled: boolean;
  hasPassword: boolean;
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export default function GalleryEditor({
  initialMeta,
  initialBlocks,
}: {
  initialMeta: EditorMeta;
  initialBlocks: ContentBlock[];
}) {
  const [meta, setMeta] = useState<EditorMeta>(initialMeta);
  const [hist, setHist] = useState<{ entries: ContentBlock[][]; index: number }>({
    entries: [initialBlocks],
    index: 0,
  });
  const blocks = hist.entries[hist.index] ?? [];
  const canUndo = hist.index > 0;
  const canRedo = hist.index < hist.entries.length - 1;

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState("");

  // Popups & modals
  const [openInsertAt, setOpenInsertAt] = useState<number | null>(null);
  const [openPillId, setOpenPillId] = useState<string | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [manageBlockId, setManageBlockId] = useState<string | null>(null);
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didMount = useRef(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  // Close popups on outside click or Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenInsertAt(null);
        setOpenPillId(null);
      }
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const commitBlocks = useCallback(
    (
      updater: ContentBlock[] | ((prev: ContentBlock[]) => ContentBlock[]),
      opts?: { replaceLast?: boolean },
    ) => {
      setHist((h) => {
        const current = h.entries[h.index] ?? [];
        const next = typeof updater === "function" ? updater(current) : updater;
        if (opts?.replaceLast && h.index > 0) {
          const entries = h.entries.slice(0, h.index);
          entries.push(next);
          return { entries, index: entries.length - 1 };
        }
        const sliced = h.entries.slice(0, h.index + 1);
        const capped = sliced.length >= 60 ? sliced.slice(sliced.length - 59) : sliced;
        const entries = [...capped, next];
        return { entries, index: entries.length - 1 };
      });
      setMeta((m) => ({ ...m, hasUnpublishedChanges: true }));
    },
    [],
  );

  const lastTextEditRef = useRef<{ id: string; t: number }>({ id: "", t: 0 });

  function undo() {
    setHist((h) => (h.index > 0 ? { ...h, index: h.index - 1 } : h));
  }

  function redo() {
    setHist((h) => (h.index < h.entries.length - 1 ? { ...h, index: h.index + 1 } : h));
  }

  // Debounced autosave of draft.json
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/studio/galleries/${meta.slug}/draft`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ blocks }),
        });
        if (!res.ok) throw new Error("Failed to save draft");
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 450);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [blocks, meta.slug]);

  async function saveMetaPatch(
    patch: Partial<Pick<EditorMeta, "title" | "titleSize" | "shootDate" | "heroAssetId">>,
  ) {
    try {
      const res = await fetch(`/api/studio/galleries/${meta.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update");
      setMeta((m) => ({ ...m, ...data.meta }));
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  async function publishLive() {
    setPublishing(true);
    try {
      // Flush latest draft first
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const saveRes = await fetch(`/api/studio/galleries/${meta.slug}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocks }),
      });
      if (!saveRes.ok) throw new Error("Could not save draft before publishing");

      const pubRes = await fetch(`/api/studio/galleries/${meta.slug}/publish`, { method: "POST" });
      const data = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok) throw new Error(data.error || "Publish failed");
      setMeta((m) => ({ ...m, ...data.meta }));
      setSaveState("saved");
      setToast("Live site updated");
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  function insertBlock(index: number, type: ContentBlock["type"]) {
    let block: ContentBlock;
    if (type === "image") block = { id: uid(), type: "image", asset: null };
    else if (type === "grid") block = { id: uid(), type: "grid", assets: [] };
    else if (type === "video") block = { id: uid(), type: "video", asset: null, mode: "muted-loop" };
    else block = { id: uid(), type: "text", html: "", align: "left" };

    commitBlocks((prev) => {
      const next = [...prev];
      next.splice(index, 0, block);
      return next;
    });
    setOpenInsertAt(null);
  }

  function updateBlock(
    id: string,
    updater: (b: ContentBlock) => ContentBlock,
    opts?: { replaceLast?: boolean },
  ) {
    commitBlocks((prev) => prev.map((b) => (b.id === id ? updater(b) : b)), opts);
  }

  function deleteBlock(id: string) {
    commitBlocks((prev) => prev.filter((b) => b.id !== id));
    setOpenPillId(null);
  }

  async function uploadImages(files: FileList | File[]): Promise<MediaAsset[]> {
    const list = Array.from(files);
    const form = new FormData();
    for (const f of list) form.append("files", f);
    const res = await fetch(`/api/studio/galleries/${meta.slug}/upload`, {
      method: "POST",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Upload failed");
    return data.assets as MediaAsset[];
  }

  async function uploadVideo(file: File): Promise<MediaAsset> {
    // Stream raw binary so large videos up to 1 GB don't buffer in multipart memory
    const res = await fetch(
      `/api/studio/galleries/${meta.slug}/upload?filename=${encodeURIComponent(file.name)}`,
      {
        method: "POST",
        headers: { "Content-Type": file.type || "video/mp4" },
        body: file,
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Video upload failed");
    return (data.assets as MediaAsset[])[0];
  }

  async function handleBlockUpload(block: ContentBlock, files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length) return;
    setUploadingBlockId(block.id);
    try {
      if (block.type === "video") {
        const asset = await uploadVideo(arr[0]);
        updateBlock(block.id, (b) => (b.type === "video" ? { ...b, asset } : b));
      } else if (block.type === "image") {
        const [asset] = await uploadImages([arr[0]]);
        if (asset) updateBlock(block.id, (b) => (b.type === "image" ? { ...b, asset } : b));
      } else if (block.type === "grid") {
        const assets = await uploadImages(arr);
        updateBlock(block.id, (b) => (b.type === "grid" ? { ...b, assets: [...b.assets, ...assets] } : b));
      }
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setUploadingBlockId(null);
    }
  }

  const manageBlock = manageBlockId ? blocks.find((b) => b.id === manageBlockId) : null;
  const statusLabel = !meta.publishedAt
    ? "Draft"
    : meta.hasUnpublishedChanges
      ? "Draft changes"
      : "Live";

  return (
    <div
      className="ed-page"
      onClick={() => {
        if (openInsertAt !== null) setOpenInsertAt(null);
        if (openPillId !== null) setOpenPillId(null);
      }}
    >
      {/* Slim Top Editor Bar (constrained to 1800px max-width) */}
      <header className="ed-topbar">
        <div className="container ed-topbar-inner">
          <div className="ed-topbar-left">
            <Link href="/studio" className="ed-back">
              <ArrowLeftIcon size={13} /> Home
            </Link>
            <input
              className="ed-title-input"
              value={meta.title}
              onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))}
              onBlur={() => meta.title.trim() && saveMetaPatch({ title: meta.title.trim() })}
              aria-label="Gallery title"
            />
            <div className="ed-size-seg" role="group" aria-label="Client title size">
              {(["sm", "md", "lg"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`ed-size-btn${(meta.titleSize ?? "md") === sz ? " is-active" : ""}`}
                  onClick={() => {
                    setMeta((m) => ({ ...m, titleSize: sz }));
                    saveMetaPatch({ titleSize: sz });
                  }}
                  title={`Client title size: ${sz.toUpperCase()}`}
                >
                  {sz.toUpperCase()}
                </button>
              ))}
            </div>
            <input
              className="ed-date-input"
              type="date"
              value={meta.shootDate}
              onChange={(e) => {
                const v = e.target.value;
                setMeta((m) => ({ ...m, shootDate: v }));
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) saveMetaPatch({ shootDate: v });
              }}
              aria-label="Shoot date"
            />
            <span className={`ed-status-badge ${statusLabel === "Live" ? "is-live" : ""}`}>
              {statusLabel}
            </span>
            {saveState === "saving" && <span className="ed-save-hint">Saving…</span>}
            {saveState === "error" && <span className="ed-save-hint is-err">Save failed</span>}
          </div>

          <div className="ed-topbar-right">
            <button
              type="button"
              className="ed-top-btn"
              disabled={!canUndo}
              onClick={undo}
              title="Undo (Ctrl+Z)"
            >
              <UndoIcon size={13} /> Undo
            </button>
            <button
              type="button"
              className="ed-top-btn"
              disabled={!canRedo}
              onClick={redo}
              title="Redo (Ctrl+Y)"
            >
              <RedoIcon size={13} /> Redo
            </button>
            <button
              type="button"
              className="ed-top-btn"
              onClick={async () => {
                if (saveTimer.current) {
                  clearTimeout(saveTimer.current);
                  saveTimer.current = null;
                }
                setSaveState("saving");
                try {
                  const res = await fetch(`/api/studio/galleries/${meta.slug}/draft`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ blocks }),
                  });
                  if (res.ok) setSaveState("saved");
                } catch {
                  setSaveState("error");
                }
                window.open(`/g/${meta.slug}?preview=1`, "_blank", "noopener,noreferrer");
              }}
            >
              Preview
            </button>
            <button
              type="button"
              className="ed-publish-btn"
              disabled={publishing}
              onClick={publishLive}
            >
              {publishing ? "Updating…" : "Update Live Site"}
            </button>
          </div>
        </div>
      </header>

      {/* Full-Width 1:1 WYSIWYG Canvas (max-width 1800px, 8px gutters) */}
      <main className="container ed-canvas">
        <InsertDivider
          index={0}
          alwaysVisible={blocks.length === 0}
          open={openInsertAt === 0}
          onToggle={(e) => {
            e.stopPropagation();
            setOpenPillId(null);
            setOpenInsertAt((cur) => (cur === 0 ? null : 0));
          }}
          onSelect={(type) => insertBlock(0, type)}
        />

        {blocks.length === 0 && (
          <div className="ed-empty-canvas">Click the + button above to add your first row.</div>
        )}

        {blocks.map((block, idx) => (
          <div key={block.id} className="ed-row-group">
            <RowWrapper
              block={block}
              slug={meta.slug}
              pillOpen={openPillId === block.id}
              uploading={uploadingBlockId === block.id}
              onTogglePill={(e) => {
                e.stopPropagation();
                setOpenInsertAt(null);
                setOpenPillId((cur) => (cur === block.id ? null : block.id));
              }}
              onReorder={() => {
                setOpenPillId(null);
                setReorderOpen(true);
              }}
              onManageImages={() => {
                setOpenPillId(null);
                setManageBlockId(block.id);
              }}
              onDelete={() => deleteBlock(block.id)}
              onUpload={(files) => handleBlockUpload(block, files)}
              onChangeVideoMode={(mode) => {
                updateBlock(block.id, (b) => (b.type === "video" ? { ...b, mode } : b));
                setOpenPillId(null);
              }}
              onChangeText={(next) => {
                const now = Date.now();
                const coalesce =
                  lastTextEditRef.current.id === block.id && now - lastTextEditRef.current.t < 600;
                lastTextEditRef.current = { id: block.id, t: now };
                updateBlock(
                  block.id,
                  (b) => (b.type === "text" ? { ...b, html: next.html, align: next.align } : b),
                  { replaceLast: coalesce },
                );
              }}
            />

            <InsertDivider
              index={idx + 1}
              alwaysVisible={false}
              open={openInsertAt === idx + 1}
              onToggle={(e) => {
                e.stopPropagation();
                setOpenPillId(null);
                setOpenInsertAt((cur) => (cur === idx + 1 ? null : idx + 1));
              }}
              onSelect={(type) => insertBlock(idx + 1, type)}
            />
          </div>
        ))}
      </main>

      {reorderOpen && (
        <ReorderModal
          slug={meta.slug}
          blocks={blocks}
          onCancel={() => setReorderOpen(false)}
          onSave={(next) => {
            commitBlocks(next);
            setReorderOpen(false);
          }}
        />
      )}

      {manageBlock && (manageBlock.type === "grid" || manageBlock.type === "image") && (
        <ManageImagesOverlay
          slug={meta.slug}
          assets={
            manageBlock.type === "grid"
              ? manageBlock.assets
              : manageBlock.asset
                ? [manageBlock.asset]
                : []
          }
          single={manageBlock.type === "image"}
          heroAssetId={meta.heroAssetId}
          onUploadFiles={uploadImages}
          onSetHero={(assetId) => {
            saveMetaPatch({ heroAssetId: assetId });
            setToast("Studio cover updated");
          }}
          onCancel={() => setManageBlockId(null)}
          onDone={(nextAssets) => {
            updateBlock(manageBlock.id, (b) => {
              if (b.type === "grid") return { ...b, assets: nextAssets };
              if (b.type === "image") return { ...b, asset: nextAssets[0] ?? null };
              return b;
            });
            setManageBlockId(null);
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

// ---------- Blue Insertion Divider + 4-Panel Popup ----------

function InsertDivider({
  index,
  alwaysVisible,
  open,
  onToggle,
  onSelect,
}: {
  index: number;
  alwaysVisible: boolean;
  open: boolean;
  onToggle: (e: React.MouseEvent) => void;
  onSelect: (type: ContentBlock["type"]) => void;
}) {
  return (
    <div className={`ed-divider${alwaysVisible ? " is-always" : ""}${open ? " is-open" : ""}`}>
      <div className="ed-divider-line" />
      <button
        type="button"
        className="ed-plus-btn"
        aria-label={`Insert content at position ${index + 1}`}
        onClick={onToggle}
      >
        <PlusIcon size={14} />
      </button>

      {open && (
        <div
          className="ed-4panel"
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="ed-4panel-item"
            onClick={() => onSelect("image")}
            title="Image"
            aria-label="Add Image"
          >
            <ImageIcon size={22} />
          </button>
          <button
            type="button"
            className="ed-4panel-item"
            onClick={() => onSelect("grid")}
            title="Photo Grid"
            aria-label="Add Photo Grid"
          >
            <GridIcon size={21} />
          </button>
          <button
            type="button"
            className="ed-4panel-item"
            onClick={() => onSelect("video")}
            title="Video"
            aria-label="Add Video"
          >
            <VideoIcon size={22} />
          </button>
          <button
            type="button"
            className="ed-4panel-item"
            onClick={() => onSelect("text")}
            title="Text"
            aria-label="Add Text"
          >
            <TypeIcon size={22} />
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Row Wrapper (Blue Pill Menu + Content / Empty Upload Module) ----------

function RowWrapper({
  block,
  slug,
  pillOpen,
  uploading,
  onTogglePill,
  onReorder,
  onManageImages,
  onDelete,
  onUpload,
  onChangeVideoMode,
  onChangeText,
}: {
  block: ContentBlock;
  slug: string;
  pillOpen: boolean;
  uploading: boolean;
  onTogglePill: (e: React.MouseEvent) => void;
  onReorder: () => void;
  onManageImages: () => void;
  onDelete: () => void;
  onUpload: (files: FileList | File[]) => void;
  onChangeVideoMode: (mode: VideoMode) => void;
  onChangeText: (next: { html: string; align: "left" | "center" | "right" }) => void;
}) {
  const replaceVideoRef = useRef<HTMLInputElement>(null);

  const pillLabel =
    block.type === "grid"
      ? "Photo grid"
      : block.type === "image"
        ? "Image"
        : block.type === "video"
          ? "Video"
          : "Text";

  const isEmpty =
    (block.type === "image" && !block.asset) ||
    (block.type === "grid" && block.assets.length === 0) ||
    (block.type === "video" && !block.asset);

  return (
    <section className={`ed-row${pillOpen ? " is-pill-open" : ""}${isEmpty ? " is-empty-row" : ""}`}>
      {/* Top-Left Blue Pill */}
      <div className="ed-pill-anchor" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ed-row-pill" onClick={onTogglePill}>
          <PencilIcon size={11} />
          <span>{pillLabel}</span>
          <ChevronDownIcon size={11} className="ed-caret" />
        </button>

        {pillOpen && (
          <div className="ed-pill-menu" role="menu">
            <button type="button" onClick={onReorder}>
              Reorder Page Content
            </button>
            {(block.type === "grid" || block.type === "image") && (
              <button type="button" onClick={onManageImages}>
                Manage Images
              </button>
            )}
            {block.type === "video" && block.asset && (
              <>
                <div className="ed-pill-sep" />
                <button
                  type="button"
                  className="ed-pill-opt"
                  onClick={() => onChangeVideoMode("muted-loop")}
                >
                  {block.mode === "muted-loop" && <CheckIcon size={12} />} Muted Loop
                </button>
                <button
                  type="button"
                  className="ed-pill-opt"
                  onClick={() => onChangeVideoMode("controls")}
                >
                  {block.mode === "controls" && <CheckIcon size={12} />} Player Controls
                </button>
                <button
                  type="button"
                  onClick={() => replaceVideoRef.current?.click()}
                >
                  Replace Video
                </button>
              </>
            )}
            <div className="ed-pill-sep" />
            <button type="button" className="danger" onClick={onDelete}>
              {block.type === "grid" ? "Delete Grid" : "Delete Row"}
            </button>
          </div>
        )}

        {block.type === "video" && (
          <input
            ref={replaceVideoRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
            hidden
            onChange={(e) => {
              if (e.target.files?.length) onUpload(e.target.files);
              e.target.value = "";
            }}
          />
        )}
      </div>

      {/* Block Body */}
      {block.type === "image" &&
        (block.asset ? (
          <div className="ed-single-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl(slug, block.asset)}
              alt=""
              width={block.asset.width}
              height={block.asset.height}
            />
          </div>
        ) : (
          <EmptyUploadModule
            prompt="Add a Photo:"
            accept="image/*"
            multiple={false}
            uploading={uploading}
            onFiles={onUpload}
          />
        ))}

      {block.type === "grid" &&
        (block.assets.length > 0 ? (
          <JustifiedGrid slug={slug} assets={block.assets} />
        ) : (
          <EmptyUploadModule
            prompt="Add Photos to create your grid:"
            accept="image/*"
            multiple
            uploading={uploading}
            onFiles={onUpload}
          />
        ))}

      {block.type === "video" &&
        (block.asset ? (
          <VideoPlayer slug={slug} asset={block.asset} mode={block.mode} />
        ) : (
          <EmptyUploadModule
            prompt="Add a Video:"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
            multiple={false}
            uploading={uploading}
            onFiles={onUpload}
          />
        ))}

      {block.type === "text" && (
        <TextBlockEditor html={block.html} align={block.align} onChange={onChangeText} />
      )}
    </section>
  );
}

// ---------- Empty Upload Placeholder (ONLY single circular Upload Files button — NO Lightroom) ----------

function EmptyUploadModule({
  prompt,
  accept,
  multiple,
  uploading,
  onFiles,
}: {
  prompt: string;
  accept: string;
  multiple: boolean;
  uploading: boolean;
  onFiles: (files: FileList | File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={`ed-upload-box${dragging ? " is-drag" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
      }}
    >
      <p className="ed-upload-prompt">{prompt}</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="ed-upload-circle-wrap"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        <span className={`ed-upload-circle${uploading ? " is-busy" : ""}`} aria-hidden>
          <UploadIcon size={22} />
        </span>
        <span className="ed-upload-label">{uploading ? "Uploading…" : "Upload Files"}</span>
      </button>
    </div>
  );
}
