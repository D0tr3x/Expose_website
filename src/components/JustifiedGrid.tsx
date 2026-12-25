"use client";

import type { MediaAsset } from "@/lib/types";

/**
 * Partition assets into balanced justified rows.
 * - 1..4 assets stay in a single editorial row (matching oxidestudio.cc asymmetric 2-up / 3-up / 4-up).
 * - 5+ assets are partitioned cleanly so each row sums to ~3.4 aspect ratio.
 */
export function partitionIntoRows(assets: MediaAsset[]): MediaAsset[][] {
  if (assets.length <= 4) return assets.length ? [assets] : [];

  const rows: MediaAsset[][] = [];
  let current: MediaAsset[] = [];
  let sum = 0;

  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const ratio = a.width && a.height ? a.width / a.height : 1.5;
    current.push(a);
    sum += ratio;

    const remaining = assets.length - 1 - i;
    if ((sum >= 3.2 || current.length >= 4) && remaining !== 1) {
      rows.push(current);
      current = [];
      sum = 0;
    }
  }
  if (current.length) rows.push(current);
  return rows;
}

export function previewUrl(slug: string, asset: MediaAsset) {
  return `/api/media/${slug}/previews/${asset.id}.webp`;
}

export function thumbUrl(slug: string, asset: MediaAsset) {
  return `/api/media/${slug}/thumbs/${asset.id}.webp`;
}

export function videoUrl(slug: string, asset: MediaAsset) {
  return `/api/media/${slug}/videos/${asset.storedFile}`;
}

export default function JustifiedGrid({
  slug,
  assets,
  onAssetClick,
  renderOverlay,
}: {
  slug: string;
  assets: MediaAsset[];
  onAssetClick?: (asset: MediaAsset) => void;
  renderOverlay?: (asset: MediaAsset) => React.ReactNode;
}) {
  const rows = partitionIntoRows(assets);

  return (
    <div className="jg-stack">
      {rows.map((row, ri) => (
        <div className="jg-row" key={row.map((a) => a.id).join("-") || ri}>
          {row.map((asset) => {
            const w = asset.width || 1600;
            const h = asset.height || 1200;
            const ratio = w / h;
            return (
              <div
                key={asset.id}
                className={`jg-item${onAssetClick ? " is-clickable" : ""}`}
                style={{
                  flex: `${ratio} 1 0%`,
                  aspectRatio: `${w} / ${h}`,
                }}
                onClick={onAssetClick ? () => onAssetClick(asset) : undefined}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl(slug, asset)}
                  alt=""
                  width={w}
                  height={h}
                  loading="lazy"
                  draggable={false}
                />
                {renderOverlay?.(asset)}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
