"use client";

import { useEffect, useRef, useState } from "react";
import type { ContentBlock } from "@/lib/types";
import { thumbUrl } from "@/components/JustifiedGrid";
import { ArrowDownIcon, ArrowUpIcon, GripIcon, PlayIcon } from "@/components/Icons";

function labelFor(block: ContentBlock): string {
  switch (block.type) {
    case "image":
      return block.asset ? "Image" : "Image (Empty)";
    case "grid":
      return `Photo Grid (${block.assets.length} ${block.assets.length === 1 ? "Image" : "Images"})`;
    case "video":
      return block.asset ? "Video" : "Video (Empty)";
    case "text":
      return "Text";
  }
}

export default function ReorderModal({
  slug,
  blocks,
  onCancel,
  onSave,
}: {
  slug: string;
  blocks: ContentBlock[];
  onCancel: () => void;
  onSave: (next: ContentBlock[]) => void;
}) {
  const [items, setItems] = useState<ContentBlock[]>(blocks);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef(0);
  const rowHeight = useRef(66);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(from, 1);
      copy.splice(to, 0, picked);
      return copy;
    });
  }

  // Smooth pointer-driven drag reordering (zero native HTML5 drag choppiness)
  function startPointerDrag(id: string, e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    const rowEl = e.currentTarget;
    rowHeight.current = rowEl.getBoundingClientRect().height + 6;
    dragStartY.current = e.clientY;
    setDragId(id);
    setDragOffsetY(0);

    function onMove(ev: PointerEvent) {
      const dy = ev.clientY - dragStartY.current;
      const step = rowHeight.current;
      if (Math.abs(dy) >= step * 0.55) {
        const dir = dy > 0 ? 1 : -1;
        setItems((prev) => {
          const idx = prev.findIndex((b) => b.id === id);
          const nextIdx = idx + dir;
          if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
          const copy = [...prev];
          const [picked] = copy.splice(idx, 1);
          copy.splice(nextIdx, 0, picked);
          dragStartY.current += dir * step;
          return copy;
        });
        setDragOffsetY(ev.clientY - dragStartY.current);
      } else {
        setDragOffsetY(dy);
      }
    }

    function onUp() {
      setDragId(null);
      setDragOffsetY(0);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  return (
    <div className="ed-overlay-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="ed-reorder-modal" role="dialog" aria-modal="true" aria-label="Reorder Content">
        <h2>Reorder Content</h2>
        <p className="ed-reorder-sub">Drag rows smoothly to change the gallery sequence.</p>
        <div className="ed-reorder-list" ref={listRef}>
          {items.map((block, idx) => {
            const thumbs =
              block.type === "grid"
                ? block.assets.slice(0, 4).map((a) => thumbUrl(slug, a))
                : block.type === "image" && block.asset
                  ? [thumbUrl(slug, block.asset)]
                  : [];
            const isDragging = dragId === block.id;

            return (
              <div
                key={block.id}
                className={`ed-reorder-row${isDragging ? " is-dragging" : ""}`}
                style={
                  isDragging
                    ? { transform: `translateY(${dragOffsetY}px) scale(1.015)`, zIndex: 10 }
                    : undefined
                }
                onPointerDown={(e) => startPointerDrag(block.id, e)}
              >
                <span className="ed-reorder-handle" aria-hidden>
                  <GripIcon size={14} />
                </span>
                <div className="ed-reorder-thumb-grid">
                  {block.type === "text" ? (
                    <span className="ed-reorder-badge">T</span>
                  ) : block.type === "video" ? (
                    <span className="ed-reorder-badge">
                      <PlayIcon size={14} />
                    </span>
                  ) : (
                    [0, 1, 2, 3].map((slot) =>
                      thumbs[slot] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={slot} src={thumbs[slot]} alt="" draggable={false} />
                      ) : (
                        <span key={slot} className="ed-reorder-slot" />
                      ),
                    )
                  )}
                </div>
                <span className="ed-reorder-label">{labelFor(block)}</span>
                <div className="ed-reorder-arrows">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                    aria-label="Move up"
                  >
                    <ArrowUpIcon size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, idx + 1)}
                    aria-label="Move down"
                  >
                    <ArrowDownIcon size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="ed-reorder-footer">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="ed-pill-blue" onClick={() => onSave(items)}>
            Save New Order
          </button>
        </div>
      </div>
    </div>
  );
}
