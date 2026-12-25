import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { blockAssets, galleryDir, readDraft, readLive } from "./storage";

/**
 * Remove media files in originals/, previews/, thumbs/, videos/
 * that are not referenced by either draft.json or live.json.
 */
export async function cleanupOrphanMedia(slug: string): Promise<number> {
  const [draft, live] = await Promise.all([readDraft(slug), readLive(slug)]);
  const keepIds = new Set<string>();
  for (const a of [...blockAssets(draft), ...blockAssets(live)]) {
    keepIds.add(a.id);
  }

  const dir = galleryDir(slug);
  const tiers = ["originals", "previews", "thumbs", "videos"] as const;
  let removed = 0;

  for (const tier of tiers) {
    const tierDir = path.join(dir, tier);
    let files: string[] = [];
    try {
      files = await fs.readdir(tierDir);
    } catch {
      continue;
    }
    for (const file of files) {
      const dot = file.lastIndexOf(".");
      const id = dot > 0 ? file.slice(0, dot) : file;
      if (!keepIds.has(id)) {
        await fs.rm(path.join(tierDir, file), { force: true });
        removed++;
      }
    }
  }

  return removed;
}
