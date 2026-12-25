import fs from "node:fs/promises";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { handleErrors, jsonError } from "@/lib/api";
import { requireClientAccess } from "@/lib/client-access";
import { blockAssets, mediaPath, readDraft, readLive } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

function uniqueFilename(originalName: string, used: Set<string>): string {
  const safe = path.basename(originalName || "photo.jpg").replace(/[\\/:*?"<>|\r\n\0]/g, "_");
  if (!used.has(safe.toLowerCase())) {
    used.add(safe.toLowerCase());
    return safe;
  }
  const ext = path.extname(safe);
  const stem = safe.slice(0, safe.length - ext.length);
  for (let i = 2; ; i++) {
    const candidate = `${stem} (${i})${ext}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
  }
}

export async function GET(req: Request, { params }: Ctx) {
  return handleErrors(async () => {
    const { slug } = await params;
    const url = new URL(req.url);
    const allowPreview = url.searchParams.get("preview") === "1";
    const { isPreview } = await requireClientAccess(slug, { allowPreview });

    const blocks = isPreview ? await readDraft(slug) : await readLive(slug);
    let assets = blockAssets(blocks);

    const idsParam = url.searchParams.get("ids");
    if (idsParam) {
      const wanted = new Set(
        idsParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
      assets = assets.filter((a) => wanted.has(a.id));
    }

    if (assets.length === 0) {
      return jsonError("No files to download", 404);
    }

    // Verify files exist before streaming
    const entries: { fullPath: string; zipName: string }[] = [];
    const used = new Set<string>();
    for (const a of assets) {
      const tier = a.kind === "video" ? "videos" : "originals";
      const fullPath = mediaPath(slug, tier, a.storedFile);
      try {
        await fs.access(fullPath);
        entries.push({ fullPath, zipName: uniqueFilename(a.originalName, used) });
      } catch {
        // Skip missing files gracefully
      }
    }

    if (entries.length === 0) {
      return jsonError("Files not found on disk", 404);
    }

    const pass = new PassThrough();
    const archive = new ZipArchive({ store: true }); // store=true: images/videos are already compressed; fast streaming!
    archive.on("error", (err) => pass.destroy(err));
    archive.pipe(pass);

    for (const e of entries) {
      archive.file(e.fullPath, { name: e.zipName });
    }
    void archive.finalize();

    const suffix = idsParam ? "-selected" : "";
    const webStream = Readable.toWeb(pass) as ReadableStream;
    return new Response(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${slug}${suffix}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
