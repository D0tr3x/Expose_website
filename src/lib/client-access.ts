import "server-only";
import { isGalleryUnlocked, isStudioAuthed } from "./auth";
import { StorageError, readMeta } from "./storage";
import type { ContentBlock, GalleryMeta, MediaAsset } from "./types";

/** Strip studio-only captions before sending blocks to clients. */
export function stripCaptions(blocks: ContentBlock[]): ContentBlock[] {
  const cleanAsset = (a: MediaAsset): MediaAsset => {
    const { caption: _c, ...rest } = a;
    return rest;
  };
  return blocks.map((b) => {
    if (b.type === "image" && b.asset) return { ...b, asset: cleanAsset(b.asset) };
    if (b.type === "grid") return { ...b, assets: b.assets.map(cleanAsset) };
    if (b.type === "video" && b.asset) return { ...b, asset: cleanAsset(b.asset) };
    return b;
  });
}

export async function requireClientAccess(
  slug: string,
  opts?: { allowPreview?: boolean },
): Promise<{ meta: GalleryMeta; isPreview: boolean }> {
  const meta = await readMeta(slug);
  if (!meta) throw new StorageError("Gallery not found", 404);

  if (opts?.allowPreview && (await isStudioAuthed())) {
    return { meta, isPreview: true };
  }

  if (!meta.publishedAt || meta.disabled) {
    throw new StorageError("This gallery is not available", 404);
  }

  if (meta.passwordHash && !(await isGalleryUnlocked(slug))) {
    throw new StorageError("Password required", 401);
  }

  return { meta, isPreview: false };
}
