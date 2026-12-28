"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ContentBlock, GalleryInteractions, MediaAsset, TitleSize } from "@/lib/types";
import { formatShootDate, plural } from "@/lib/format";
import { sanitizeRichText } from "@/lib/sanitize";
import JustifiedGrid, { previewUrl } from "@/components/JustifiedGrid";
import VideoPlayer from "@/components/VideoPlayer";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  HeartIcon,
  SendIcon,
} from "@/components/Icons";
import "./gallery.css";

export default function ClientGallery({
  slug,
  title,
  titleSize = "md",
  shootDate,
  isPreview,
  blocks,
  initialInteractions,
}: {
  slug: string;
  title: string;
  titleSize?: TitleSize;
  shootDate: string;
  isPreview: boolean;
  blocks: ContentBlock[];
  initialInteractions: GalleryInteractions;
}) {
  const [interactions, setInteractions] = useState<GalleryInteractions>(initialInteractions);
  const [popId, setPopId] = useState<string | null>(null);
  const [likedOnly, setLikedOnly] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  // Lightbox state
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [photoCommentText, setPhotoCommentText] = useState("");
  const [photoCommentBusy, setPhotoCommentBusy] = useState(false);

  // Bottom gallery feedback state
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackAuthor, setFeedbackAuthor] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Ordered flat list of all photo assets
  const allPhotos = useMemo(() => {
    const out: MediaAsset[] = [];
    for (const b of blocks) {
      if (b.type === "image" && b.asset) out.push(b.asset);
      else if (b.type === "grid") out.push(...b.assets);
    }
    return out;
  }, [blocks]);

  const videoCount = useMemo(
    () => blocks.filter((b) => b.type === "video" && b.asset).length,
    [blocks],
  );

  const likedPhotos = useMemo(
    () => allPhotos.filter((a) => interactions.likes[a.id]),
    [allPhotos, interactions.likes],
  );

  const lightboxList = likedOnly ? likedPhotos : allPhotos;
  const lightboxIdx = lightboxId ? lightboxList.findIndex((a) => a.id === lightboxId) : -1;
  const lightboxAsset = lightboxIdx >= 0 ? lightboxList[lightboxIdx] : null;

  // Preload previous & next lightbox images for buttery smooth zero-flash navigation
  useEffect(() => {
    if (lightboxIdx < 0) return;
    const neighbors = [lightboxList[lightboxIdx - 1], lightboxList[lightboxIdx + 1]].filter(Boolean);
    for (const n of neighbors) {
      const img = new window.Image();
      img.src = previewUrl(slug, n);
    }
  }, [lightboxIdx, lightboxList, slug]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (!lightboxAsset) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lightboxAsset]);

  const toggleLike = useCallback(
    async (assetId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setInteractions((prev) => {
        const next = { ...prev.likes };
        if (next[assetId]) delete next[assetId];
        else next[assetId] = true;
        return { ...prev, likes: next };
      });
      setPopId(assetId);
      setTimeout(() => setPopId((cur) => (cur === assetId ? null : cur)), 320);

      try {
        const res = await fetch(`/api/g/${slug}/like`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetId }),
        });
        if (res.ok) {
          const data = await res.json();
          setInteractions((prev) => ({ ...prev, likes: data.likes }));
        }
      } catch {
        // Keep UI responsive
      }
    },
    [slug],
  );

  const toggleSelect = useCallback((assetId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  }, []);

  function handlePhotoClick(asset: MediaAsset) {
    if (selectMode) {
      toggleSelect(asset.id);
    } else {
      setLightboxId(asset.id);
    }
  }

  // Lightbox keyboard shortcuts
  useEffect(() => {
    if (!lightboxAsset) return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        if (e.key === "Escape") setLightboxId(null);
        return;
      }
      if (e.key === "Escape") {
        setLightboxId(null);
      } else if (e.key === "ArrowRight" && lightboxIdx < lightboxList.length - 1) {
        setLightboxId(lightboxList[lightboxIdx + 1].id);
      } else if (e.key === "ArrowLeft" && lightboxIdx > 0) {
        setLightboxId(lightboxList[lightboxIdx - 1].id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxAsset, lightboxIdx, lightboxList]);

  async function submitPhotoComment(e: React.FormEvent) {
    e.preventDefault();
    if (!lightboxAsset || !photoCommentText.trim()) return;
    setPhotoCommentBusy(true);
    try {
      const res = await fetch(`/api/g/${slug}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: lightboxAsset.id,
          author: feedbackAuthor.trim() || undefined,
          text: photoCommentText.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setInteractions(data.interactions);
        setPhotoCommentText("");
      }
    } finally {
      setPhotoCommentBusy(false);
    }
  }

  async function submitGalleryFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    setFeedbackBusy(true);
    try {
      const res = await fetch(`/api/g/${slug}/comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author: feedbackAuthor.trim() || undefined,
          text: feedbackText.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setInteractions(data.interactions);
        setFeedbackText("");
        setFeedbackSent(true);
        setTimeout(() => setFeedbackSent(false), 3000);
      }
    } finally {
      setFeedbackBusy(false);
    }
  }

  const downloadAllUrl = `/api/g/${slug}/download${isPreview ? "?preview=1" : ""}`;
  const downloadSelectedUrl = `/api/g/${slug}/download?ids=${encodeURIComponent(
    Array.from(selected).join(","),
  )}${isPreview ? "&preview=1" : ""}`;

  function renderPhotoOverlay(asset: MediaAsset) {
    const isLiked = !!interactions.likes[asset.id];
    const isSelected = selected.has(asset.id);
    const isPop = popId === asset.id;

    return (
      <>
        <div
          className={`cg-vignette${
            (!selectMode && isLiked) || isSelected ? " is-active" : ""
          }`}
        />

        {/* In Select mode: NO empty circle outline, NO heart — ONLY green dot + tick once selected */}
        {isSelected && (
          <button
            type="button"
            className="cg-select-dot is-selected"
            onClick={(e) => toggleSelect(asset.id, e)}
            aria-label="Deselect photo"
            aria-pressed="true"
          >
            <CheckIcon size={13} />
          </button>
        )}

        {/* Top-right Heart (hidden during Select mode; stays visible once liked otherwise) */}
        {!selectMode && (
          <button
            type="button"
            className={`cg-heart${isLiked ? " is-liked" : ""}${isPop ? " is-pop" : ""}`}
            onClick={(e) => toggleLike(asset.id, e)}
            aria-label={isLiked ? "Unlike photo" : "Like photo"}
            aria-pressed={isLiked}
          >
            <HeartIcon size={18} filled={isLiked} />
          </button>
        )}
      </>
    );
  }

  const showFloatingBar = selectMode || selected.size > 0;
  const activePhotoComments = lightboxAsset
    ? (interactions.photoComments[lightboxAsset.id] ?? [])
    : [];

  return (
    <div className="cg-page">
      {isPreview && (
        <div className="cg-preview-banner">
          Previewing unpublished draft — clients only see changes after you click Update Live Site.
        </div>
      )}

      {/* Padded Floating Select Bar centered at top of viewport */}
      {showFloatingBar && (
        <div className="cg-select-bar" role="region" aria-label="Selection actions">
          <span className="cg-select-count">{selected.size} selected</span>
          {selected.size > 0 ? (
            <a className="cg-select-dl" href={downloadSelectedUrl}>
              Download Selected
            </a>
          ) : (
            <span className="cg-select-hint">Click photos to select</span>
          )}
          <button
            type="button"
            className="cg-select-done"
            onClick={() => {
              setSelected(new Set());
              setSelectMode(false);
            }}
          >
            {selected.size > 0 ? "Clear / Done" : "Done"}
          </button>
        </div>
      )}

      {/* Non-Fixed Scrolling Header (matches reference design language) */}
      <header className="container cg-header">
        <h1 className={`cg-title is-${titleSize}`}>{title}</h1>
        <div className="cg-meta">
          <span className="cg-meta-chip">{formatShootDate(shootDate)}</span>
          <span className="cg-meta-chip">
            {plural(allPhotos.length, "photo")}
            {videoCount > 0 && `, ${plural(videoCount, "video")}`}
          </span>
        </div>
        <nav className="cg-nav" aria-label="Gallery actions">
          <button
            type="button"
            className={`cg-nav-pill${likedOnly ? " is-active" : ""}`}
            onClick={() => setLikedOnly((v) => !v)}
          >
            <HeartIcon size={13} filled={likedOnly} />
            <span>Liked</span>
            <span className="cg-nav-count">{likedPhotos.length}</span>
          </button>
          <button
            type="button"
            className={`cg-nav-pill${selectMode ? " is-active" : ""}`}
            onClick={() => setSelectMode((v) => !v)}
          >
            {selectMode && <CheckIcon size={13} />}
            <span>Select</span>
          </button>
          {allPhotos.length + videoCount > 0 && (
            <a className="cg-nav-pill is-primary" href={downloadAllUrl}>
              Download
            </a>
          )}
        </nav>
      </header>

      {/* Gallery Content (1800px max-width, 8px gutters, 0px corners) */}
      <main className="container cg-main">
        {likedOnly ? (
          likedPhotos.length === 0 ? (
            <div className="cg-empty">No liked photos yet.</div>
          ) : (
            <JustifiedGrid
              slug={slug}
              assets={likedPhotos}
              onAssetClick={handlePhotoClick}
              renderOverlay={renderPhotoOverlay}
            />
          )
        ) : blocks.length === 0 ? (
          <div className="cg-empty">This gallery has no photos yet.</div>
        ) : (
          <div className="cg-stack">
            {blocks.map((block) => {
              if (block.type === "image" && block.asset) {
                const asset = block.asset;
                return (
                  <div
                    key={block.id}
                    className="cg-single-wrap"
                    onClick={() => handlePhotoClick(asset)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl(slug, asset)}
                      alt=""
                      width={asset.width}
                      height={asset.height}
                      loading="lazy"
                      draggable={false}
                    />
                    {renderPhotoOverlay(asset)}
                  </div>
                );
              }
              if (block.type === "grid" && block.assets.length > 0) {
                return (
                  <JustifiedGrid
                    key={block.id}
                    slug={slug}
                    assets={block.assets}
                    onAssetClick={handlePhotoClick}
                    renderOverlay={renderPhotoOverlay}
                  />
                );
              }
              if (block.type === "video" && block.asset) {
                return (
                  <VideoPlayer
                    key={block.id}
                    slug={slug}
                    asset={block.asset}
                    mode={block.mode}
                  />
                );
              }
              if (block.type === "text" && block.html.trim()) {
                return (
                  <div
                    key={block.id}
                    className="cg-text-block"
                    style={{ textAlign: block.align || "left" }}
                    dangerouslySetInnerHTML={{ __html: sanitizeRichText(block.html) }}
                  />
                );
              }
              return null;
            })}
          </div>
        )}

        {/* Bottom Gallery Feedback Card (NOT a footer — follows reference style language) */}
        <section className="cg-feedback-card" aria-label="Gallery notes">
          <h2 className="cg-feedback-heading">Gallery Notes</h2>
          <p className="cg-feedback-sub">Leave general notes or request edits for this gallery.</p>
          <form onSubmit={submitGalleryFeedback}>
            <textarea
              className="cg-feedback-textarea"
              rows={3}
              placeholder="Write a note..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
            />
            <div className="cg-feedback-row">
              <input
                type="text"
                className="cg-feedback-name"
                placeholder="Your name (optional)"
                value={feedbackAuthor}
                onChange={(e) => setFeedbackAuthor(e.target.value)}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={feedbackBusy || !feedbackText.trim()}
              >
                {feedbackBusy ? "Sending…" : "Send Note"}
              </button>
            </div>
            {feedbackSent && <p className="cg-feedback-ok">Note sent.</p>}
          </form>

          {interactions.galleryComments.length > 0 && (
            <div className="cg-feedback-list">
              {interactions.galleryComments.map((c) => (
                <div className="cg-feedback-item" key={c.id}>
                  <p>{c.text}</p>
                  <small>
                    {c.author ? `${c.author} · ` : ""}
                    {new Date(c.createdAt).toLocaleString()}
                  </small>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Smooth Translucent White Lightbox (NO filename or caption text) */}
      {lightboxAsset && (
        <div
          className="cg-lb"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setLightboxId(null)}
        >
          <button
            type="button"
            className="cg-lb-close"
            onClick={() => setLightboxId(null)}
            aria-label="Close lightbox"
          >
            <CloseIcon size={22} />
          </button>

          {lightboxIdx > 0 && (
            <button
              type="button"
              className="cg-lb-nav cg-lb-prev"
              onClick={() => setLightboxId(lightboxList[lightboxIdx - 1].id)}
              aria-label="Previous photo"
            >
              <ChevronLeftIcon size={20} />
            </button>
          )}

          {lightboxIdx < lightboxList.length - 1 && (
            <button
              type="button"
              className="cg-lb-nav cg-lb-next"
              onClick={() => setLightboxId(lightboxList[lightboxIdx + 1].id)}
              aria-label="Next photo"
            >
              <ChevronRightIcon size={20} />
            </button>
          )}

          <div
            className="cg-lb-stage"
            onClick={(e) => e.target === e.currentTarget && setLightboxId(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl(slug, lightboxAsset)}
              alt=""
              className="cg-lb-img"
              draggable={false}
            />
          </div>

          {/* Floating Bottom Dock: existing notes above + single shadowed white pill with Like, Select & inline comment */}
          <div className="cg-lb-dock" onClick={(e) => e.stopPropagation()}>
            {activePhotoComments.length > 0 && (
              <div className="cg-lb-notes-float">
                {activePhotoComments.map((c) => (
                  <div className="cg-lb-note" key={c.id}>
                    <span>{c.text}</span>
                    {c.author && <small>{c.author}</small>}
                  </div>
                ))}
              </div>
            )}

            <form className="cg-lb-bar" onSubmit={submitPhotoComment}>
              <button
                type="button"
                className={`cg-lb-action${interactions.likes[lightboxAsset.id] ? " is-liked" : ""}${
                  popId === lightboxAsset.id ? " is-pop" : ""
                }`}
                onClick={() => toggleLike(lightboxAsset.id)}
                aria-label={interactions.likes[lightboxAsset.id] ? "Unlike photo" : "Like photo"}
                aria-pressed={!!interactions.likes[lightboxAsset.id]}
              >
                <span className="cg-lb-heart-icon">
                  <HeartIcon size={15} filled={!!interactions.likes[lightboxAsset.id]} />
                </span>
                <span>{interactions.likes[lightboxAsset.id] ? "Liked" : "Like"}</span>
              </button>

              <button
                type="button"
                className={`cg-lb-action${selected.has(lightboxAsset.id) ? " is-selected" : ""}`}
                onClick={() => toggleSelect(lightboxAsset.id)}
                aria-label={selected.has(lightboxAsset.id) ? "Deselect photo" : "Select photo"}
                aria-pressed={selected.has(lightboxAsset.id)}
              >
                {selected.has(lightboxAsset.id) && (
                  <span className="cg-lb-check-dot" aria-hidden="true">
                    <CheckIcon size={10} />
                  </span>
                )}
                <span>{selected.has(lightboxAsset.id) ? "Selected" : "Select"}</span>
              </button>

              <span className="cg-lb-sep" aria-hidden="true" />

              <input
                type="text"
                className="cg-lb-inline-input"
                placeholder="Add a comment on this photo..."
                value={photoCommentText}
                onChange={(e) => setPhotoCommentText(e.target.value)}
                aria-label="Comment on this photo"
              />
              <button
                type="submit"
                className="cg-lb-send"
                disabled={photoCommentBusy || !photoCommentText.trim()}
                aria-label="Send comment"
              >
                <SendIcon size={14} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
