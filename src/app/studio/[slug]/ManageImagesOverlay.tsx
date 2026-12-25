"use client";

import { useEffect, useRef, useState } from "react";
import type { MediaAsset } from "@/lib/types";
import { previewUrl } from "@/components/JustifiedGrid";
import { CheckIcon, CloseIcon } from "@/components/Icons";

export default function ManageImagesOverlay({
  slug,
  assets,
  single,
  heroAssetId,
  onUploadFiles,
  onSetHero,
  onCancel,
  onDone,
}: {
  slug: string;
  assets: MediaAsset[];
  single: boolean;
  heroAssetId: string | null;
  onUploadFiles: (files: FileList | File[]) => Promise<MediaAsset[]>;
  onSetHero: (assetId: string) => void;
  onCancel: () => void;
  onDone: (next: MediaAsset[]) => void;
}) {
  const [items, setItems] = useState<MediaAsset[]>(assets);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    const copy = [...items];
    const [picked] = copy.splice(from, 1);
    copy.splice(to, 0, picked);
    setItems(copy);
  }

  function updateCaption(id: string, caption: string) {
    setItems((prev) => prev.map((a) => (a.id === id ? { ...a, caption } : a)));
  }

  function removeAsset(id: string) {
    setItems((prev) => prev.filter((a) => a.id !== id));
  }

  async function handleAdd(files: FileList | null) {
    if (!files || !files.length) return;
    setUploading(true);
    setError("");
    try {
      const added = await onUploadFiles(files);
      if (single) {
        setItems(added.slice(0, 1));
      } else {
        setItems((prev) => [...prev, ...added]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="ed-manage-backdrop" role="dialog" aria-modal="true" aria-label="Manage Images">
      <div className="ed-manage-shell">
        <header className="ed-manage-top">
          <h2>Manage Images</h2>
          <div className="ed-manage-actions">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple={!single}
              hidden
              onChange={(e) => handleAdd(e.target.files)}
            />
            <button
              type="button"
              className="ed-manage-add"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? "Uploading…" : single ? "Replace Photo" : "+ Add Photos"}
            </button>
            <button type="button" className="ed-pill-grey" onClick={onCancel}>
              Cancel
            </button>
            <button type="button" className="ed-pill-blue" onClick={() => onDone(items)}>
              Done
            </button>
          </div>
        </header>

        {error && <div className="ed-manage-error">{error}</div>}

        <div className="ed-manage-body">
          {items.length === 0 ? (
            <div className="ed-manage-empty">No photos in this row. Click “+ Add Photos” above.</div>
          ) : (
            <div className="ed-manage-grid">
              {items.map((asset, idx) => (
                <div
                  key={asset.id}
                  className={`ed-manage-card${dragIdx === idx ? " is-dragging" : ""}${overIdx === idx ? " is-over" : ""}`}
                  draggable={!single}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOverIdx(idx);
                  }}
                  onDragLeave={() => setOverIdx((cur) => (cur === idx ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null) move(dragIdx, idx);
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                >
                  <div className="ed-manage-img-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={previewUrl(slug, asset)} alt="" draggable={false} />
                    <div className="ed-manage-card-tools">
                      <button
                        type="button"
                        className={`ed-manage-chip${heroAssetId === asset.id ? " is-hero" : ""}`}
                        onClick={() => onSetHero(asset.id)}
                        title="Use as studio cover banner"
                      >
                        {heroAssetId === asset.id ? (
                          <>
                            Cover <CheckIcon size={11} />
                          </>
                        ) : (
                          "Set Cover"
                        )}
                      </button>
                      <button
                        type="button"
                        className="ed-manage-chip danger"
                        onClick={() => removeAsset(asset.id)}
                        aria-label={`Remove ${asset.originalName}`}
                      >
                        <CloseIcon size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="ed-manage-caption-wrap">
                    <input
                      type="text"
                      className="ed-manage-caption"
                      placeholder="Add caption... (studio only)"
                      value={asset.caption ?? ""}
                      onChange={(e) => updateCaption(asset.id, e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
