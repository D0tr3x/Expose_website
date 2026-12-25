import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { isGalleryUnlocked, isStudioAuthed } from "@/lib/auth";
import { MEDIA_TIERS, type MediaTier, StorageError, mediaPath, readMeta } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string; tier: string; filename: string }> };

const MIME: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".m4v": "video/mp4",
};

export async function GET(req: Request, { params }: Ctx) {
  try {
    const { slug, tier, filename } = await params;
    if (!MEDIA_TIERS.includes(tier as MediaTier)) {
      return new Response("Invalid tier", { status: 400 });
    }

    const filePath = mediaPath(slug, tier as MediaTier, filename);
    const meta = await readMeta(slug);
    if (!meta) return new Response("Not found", { status: 404 });

    const studio = await isStudioAuthed();
    if (!studio) {
      if (!meta.publishedAt || meta.disabled) {
        return new Response("Not found", { status: 404 });
      }
      if (meta.passwordHash && !(await isGalleryUnlocked(slug))) {
        return new Response("Unauthorized", { status: 401 });
      }
    }

    let stat;
    try {
      stat = await fs.stat(filePath);
      if (!stat.isFile()) return new Response("Not found", { status: 404 });
    } catch {
      return new Response("Not found", { status: 404 });
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME[ext] || "application/octet-stream";
    const totalSize = stat.size;
    const rangeHeader = req.headers.get("range");

    const baseHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=31536000, immutable",
    };

    if (rangeHeader) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!m) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: { "Content-Range": `bytes */${totalSize}` },
        });
      }

      let start = m[1] ? Number(m[1]) : 0;
      let end = m[2] ? Number(m[2]) : totalSize - 1;

      if (!m[1] && m[2]) {
        // Suffix range: bytes=-500
        const suffix = Number(m[2]);
        start = Math.max(0, totalSize - suffix);
        end = totalSize - 1;
      }

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= totalSize ||
        end < start
      ) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: { "Content-Range": `bytes */${totalSize}` },
        });
      }

      end = Math.min(end, totalSize - 1);
      const chunkSize = end - start + 1;
      const stream = createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(stream) as ReadableStream;

      return new Response(webStream, {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Content-Length": String(chunkSize),
        },
      });
    }

    const stream = createReadStream(filePath);
    const webStream = Readable.toWeb(stream) as ReadableStream;
    return new Response(webStream, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(totalSize),
      },
    });
  } catch (e) {
    if (e instanceof StorageError) return new Response(e.message, { status: e.status });
    console.error(e);
    return new Response("Server error", { status: 500 });
  }
}
