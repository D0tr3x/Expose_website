"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ContentBlock, GalleryInteractions, MediaAsset } from "@/lib/types";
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
} from "@/components/Icons";
import "./gallery.css";

export default function ClientGallery({
  slug,
  title,
  shootDate,
  isPreview,
  blocks,
  initialInteractions,
}: {
  slug: string;
  title: string;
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
  const [commentOpen, setCommentOpen] = useState(false);
  const [photoCommentText, setPhotoCommentText] = useState("");
  const [photoCommentAuthor, setPhotoCommentAuthor] = useState("");
  const [photoCommentBusy, setPhotoCommentBusy] = useState(false);

  // Bottom gallery feedback state
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackAuthor, setFeedbackAuthor] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Ordered flat list of all photo assets (for counts, liked view, lightbox nav)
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

  const toggleLike = useCallback(
    async (assetId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      // Optimistic toggle + pop animation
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
        // Keep UI responsive; next reload will reconcile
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
      setCommentOpen(false);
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
        setCommentOpen(false);
      } else if (e.key === "ArrowLeft" && lightboxIdx > 0) {
        setLightboxId(lightboxList[lightboxIdx - 1].id);
        setCommentOpen(false);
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
          author: photoCommentAuthor.trim() || undefined,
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
        <div className={`cg-vignette${isLiked || isSelected || selectMode ? " is-active" : ""}`} />

        {/* Top-left Select Indicator (standard flat green dot + crisp white tick) */}
        {(selectMode || isSelected) && (
          <button
            type="button"
            className={`cg-select-dot${isSelected ? " is-selected" : ""}`}
            onClick={(e) => toggleSelect(asset.id, e)}
            aria-label={isSelected ? "Deselect photo" : "Select photo"}
            aria-pressed={isSelected}
          >
            {isSelected && <CheckIcon size={13} />}
          </button>
        )}

        {/* Top-right Heart (stays visible once liked) */}
        <button
          type="button"
          className={`cg-heart${isLiked ? " is-liked" : ""}${isPop ? " is-pop" : ""}`}
          onClick={(e) => toggleLike(asset.id, e)}
          aria-label={isLiked ? "Unlike photo" : "Like photo"}
          aria-pressed={isLiked}
        >
          <HeartIcon size={18} filled={isLiked} />
        </button>
      </>
    );
  }

  const showFloatingBar = selectMode || selected.size > 0;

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

      {/* Non-Fixed Scrolling Header (oxidestudio.cc airy editorial spirit) */}
      <header className="container cg-header">
        <h1 className="cg-title">{title}</h1>
        <div className="cg-meta">
          <span>{formatShootDate(shootDate)}</span>
          <span className="cg-sep">·</span>
          <span>
            {plural(allPhotos.length, "photo")}
            {videoCount > 0 && `, ${plural(videoCount, "video")}`}
          </span>
        </div>
        <nav className="cg-nav" aria-label="Gallery actions">
          <button
            type="button"
            className={`cg-nav-item${likedOnly ? " is-active" : ""}`}
            onClick={() => setLikedOnly((v) => !v)}
          >
            Liked ({likedPhotos.length})
          </button>
          <button
            type="button"
            className={`cg-nav-item${selectMode ? " is-active" : ""}`}
            onClick={() => setSelectMode((v) => !v)}
          >
            Select
          </button>
          {allPhotos.length + videoCount > 0 && (
            <a className="cg-nav-item" href={downloadAllUrl}>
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

        {/* Bottom Gallery Feedback Box (NOT a footer — no copyright, no links) */}
        <section className="cg-feedback" aria-label="Gallery notes">
          <form onSubmit={submitGalleryFeedback}>
            <textarea
              className="cg-feedback-textarea"
              rows={3}
              placeholder="Leave general notes or request changes for this gallery..."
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
                className="btn"
                disabled={feedbackBusy || !feedbackText.trim()}
              >
                {feedbackBusy ? "Sending…" : "Send"}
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

      {/* Translucent White Lightbox (NO filename or caption text) */}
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
              onClick={() => {
                setLightboxId(lightboxList[lightboxIdx - 1].id);
                setCommentOpen(false);
              }}
              aria-label="Previous photo"
            >
              <ChevronLeftIcon size={20} />
            </button>
          )}

          {lightboxIdx < lightboxList.length - 1 && (
            <button
              type="button"
              className="cg-lb-nav cg-lb-next"
              onClick={() => {
                setLightboxId(lightboxList[lightboxIdx + 1].id);
                setCommentOpen(false);
              }}
              aria-label="Next photo"
            >
              <ChevronRightIcon size={20} />
            </button>
          )}

          <div className="cg-lb-stage" onClick={(e) => e.target === e.currentTarget && setLightboxId(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={lightboxAsset.id}
              src={previewUrl(slug, lightboxAsset)}
              alt=""
              className="cg-lb-img"
              draggable={false}
            />
          </div>

          {/* Minimal Lightbox Actions: Like, Select, Comment */}
          <div className="cg-lb-bar">
            <button
              type="button"
              className={`cg-lb-action${interactions.likes[lightboxAsset.id] ? " is-liked" : ""}`}
              onClick={() => toggleLike(lightboxAsset.id)}
            >
              <HeartIcon size={13} filled={!!interactions.likes[lightboxAsset.id]} />
              <span>{interactions.likes[lightboxAsset.id] ? "Liked" : "Like"}</span>
            </button>
            <button
              type="button"
              className={`cg-lb-action${selected.has(lightboxAsset.id) ? " is-selected" : ""}`}
              onClick={() => toggleSelect(lightboxAsset.id)}
            >
              {selected.has(lightboxAsset.id) && <CheckIcon size={13} />}
              <span>{selected.has(lightboxAsset.id) ? "Selected" : "Select"}</span>
            </button>
            <button
              type="button"
              className={`cg-lb-action${commentOpen ? " is-active" : ""}`}
              onClick={() => setCommentOpen((v) => !v)}
            >
              Comment
              {(interactions.photoComments[lightboxAsset.id]?.length ?? 0) > 0 &&
                ` (${interactions.photoComments[lightboxAsset.id].length})`}
            </button>
          </div>

          {commentOpen && (
            <div className="cg-lb-comments" onClick={(e) => e.stopPropagation()}>
              <div className="cg-lb-comments-list">
                {(interactions.photoComments[lightboxAsset.id] ?? []).length === 0 ? (
                  <p className="cg-lb-comments-empty">Leave a note on this photo.</p>
                ) : (
                  (interactions.photoComments[lightboxAsset.id] ?? []).map((c) => (
                    <div className="cg-lb-comment" key={c.id}>
                      <p>{c.text}</p>
                      <small>
                        {c.author ? `${c.author} · ` : ""}
                        {new Date(c.createdAt).toLocaleString()}
                      </small>
                    </div>
                  ))
                )}
              </div>
              <form className="cg-lb-comment-form" onSubmit={submitPhotoComment}>
                <input
                  type="text"
                  className="cg-lb-input"
                  placeholder="Name (optional)"
                  value={photoCommentAuthor}
                  onChange={(e) => setPhotoCommentAuthor(e.target.value)}
                />
                <textarea
                  className="cg-lb-textarea"
                  rows={2}
                  placeholder="Write a note on this photo..."
                  value={photoCommentText}
                  onChange={(e) => setPhotoCommentText(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-solid"
                  disabled={photoCommentBusy || !photoCommentText.trim()}
                >
                  {photoCommentBusy ? "Sending…" : "Send"}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
