"use client";

import { useEffect, useState } from "react";
import type { ContentBlock } from "@/lib/types";
import { thumbUrl } from "@/components/JustifiedGrid";
import { ArrowDownIcon, ArrowUpIcon, GripIcon, PlayIcon } from "@/components/Icons";

function labelFor(block: ContentBlock): string {
  switch (block.type) {
    case "image":
      return block.asset ? "Image" : "Image (Empty)";
    case "grid":
      return `Grid (${block.assets.length} ${block.assets.length === 1 ? "Image" : "Images"})`;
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
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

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

  return (
    <div className="ed-overlay-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="ed-reorder-modal" role="dialog" aria-modal="true" aria-label="Reorder Content">
        <h2>Reorder Content</h2>
        <div className="ed-reorder-list">
          {items.map((block, idx) => {
            const thumbs =
              block.type === "grid"
                ? block.assets.slice(0, 4).map((a) => thumbUrl(slug, a))
                : block.type === "image" && block.asset
                  ? [thumbUrl(slug, block.asset)]
                  : [];

            return (
              <div
                key={block.id}
                className={`ed-reorder-row${dragIdx === idx ? " is-dragging" : ""}${overIdx === idx ? " is-over" : ""}`}
                draggable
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
          <button type="button" className="ed-pill-blue" onClick={() => onSave(items)}>
            Save New Order
          </button>
          <button type="button" className="ed-pill-plain" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
