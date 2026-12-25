import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import { jsonError, studioRoute } from "@/lib/api";
import { config } from "@/lib/config";
import { StorageError, galleryDir, galleryExists } from "@/lib/storage";
import type { MediaAsset } from "@/lib/types";

type Ctx = { params: Promise<{ slug: string }> };

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "avif", "tif", "tiff"]);
const VIDEO_EXTS = new Set(["mp4", "mov", "webm", "m4v"]);

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  tif: "image/tiff",
  tiff: "image/tiff",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  m4v: "video/mp4",
};

function sanitizeOriginalName(name: string): string {
  const base = path.basename(name || "upload").replace(/[\r\n\0]/g, "");
  return base.slice(0, 180) || "upload";
}

function getExt(name: string, mime: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(name);
  if (m) return m[1].toLowerCase();
  if (mime.includes("jpeg")) return "jpg";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("quicktime")) return "mov";
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4")) return "mp4";
  return "";
}

function newAssetId() {
  return crypto.randomBytes(8).toString("hex");
}

async function processImageBuffer(
  slug: string,
  buf: Buffer,
  originalName: string,
  mimeType: string,
  ext: string,
): Promise<MediaAsset> {
  if (buf.byteLength > config.maxImageUploadBytes) {
    throw new StorageError(
      `Image exceeds max upload size (${Math.round(config.maxImageUploadBytes / 1024 / 1024)} MB)`,
      413,
    );
  }

  const id = newAssetId();
  const dir = galleryDir(slug);
  const storedFile = `${id}.${ext}`;

  // Probe & auto-orient using sharp
  const img = sharp(buf, { failOn: "none" }).rotate();
  const meta = await img.metadata();
  // After .rotate(), dimensions are swapped for EXIF orientations 5..8
  const swapped = meta.orientation && meta.orientation >= 5 && meta.orientation <= 8;
  const width = (swapped ? meta.height : meta.width) || 1600;
  const height = (swapped ? meta.width : meta.height) || 1200;

  // Save untouched original
  await fs.writeFile(path.join(dir, "originals", storedFile), buf);

  // Generate web preview (~2200px long edge) & tiny thumb (~360px long edge)
  await Promise.all([
    sharp(buf, { failOn: "none" })
      .rotate()
      .resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(path.join(dir, "previews", `${id}.webp`)),
    sharp(buf, { failOn: "none" })
      .rotate()
      .resize({ width: 360, height: 360, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(path.join(dir, "thumbs", `${id}.webp`)),
  ]);

  return {
    id,
    originalName,
    storedFile,
    mimeType: mimeType || MIME_BY_EXT[ext] || "image/jpeg",
    sizeBytes: buf.byteLength,
    width,
    height,
    kind: "image",
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Supports:
 * 1) Raw streaming video upload: Content-Type: video/* (or application/octet-stream) with ?filename=...
 *    Avoids buffering 1 GB videos in RAM.
 * 2) Standard multipart/form-data with one or more `files` / `file` entries (images or videos).
 */
export const POST = studioRoute(async (req: Request, { params }: Ctx) => {
  const { slug } = await params;
  if (!(await galleryExists(slug))) throw new StorageError("Gallery not found", 404);

  const contentType = (req.headers.get("content-type") || "").toLowerCase();

  // Raw binary streaming path (ideal for large videos)
  if (!contentType.includes("multipart/form-data")) {
    const url = new URL(req.url);
    const originalName = sanitizeOriginalName(url.searchParams.get("filename") || "video.mp4");
    const ext = getExt(originalName, contentType);
    if (!VIDEO_EXTS.has(ext)) {
      return jsonError("Unsupported video format. Use MP4, MOV, or WebM.", 400);
    }
    const contentLen = Number(req.headers.get("content-length") || "0");
    if (contentLen > config.maxVideoUploadBytes) {
      return jsonError(
        `Video exceeds max upload size (${Math.round(config.maxVideoUploadBytes / 1024 / 1024)} MB)`,
        413,
      );
    }
    if (!req.body) return jsonError("Empty upload body", 400);

    const id = newAssetId();
    const storedFile = `${id}.${ext}`;
    const dest = path.join(galleryDir(slug), "videos", storedFile);

    let written = 0;
    const nodeStream = Readable.fromWeb(req.body as unknown as import("node:stream/web").ReadableStream);
    nodeStream.on("data", (chunk: Buffer) => {
      written += chunk.byteLength;
      if (written > config.maxVideoUploadBytes) {
        nodeStream.destroy(new StorageError("Video exceeds max upload size", 413));
      }
    });

    try {
      await pipeline(nodeStream, createWriteStream(dest));
    } catch (e) {
      await fs.rm(dest, { force: true });
      throw e;
    }

    const stat = await fs.stat(dest);
    const asset: MediaAsset = {
      id,
      originalName,
      storedFile,
      mimeType: MIME_BY_EXT[ext] || "video/mp4",
      sizeBytes: stat.size,
      width: 1920,
      height: 1080,
      kind: "video",
      uploadedAt: new Date().toISOString(),
    };
    return NextResponse.json({ assets: [asset] }, { status: 201 });
  }

  // Multipart path (images or smaller videos)
  const form = await req.formData();
  const entries = [...form.getAll("files"), ...form.getAll("file")].filter(
    (v): v is File => v instanceof File && v.size > 0,
  );
  if (entries.length === 0) return jsonError("No files uploaded", 400);

  const assets: MediaAsset[] = [];
  for (const file of entries) {
    const originalName = sanitizeOriginalName(file.name);
    const ext = getExt(originalName, file.type);

    if (IMAGE_EXTS.has(ext) || file.type.startsWith("image/")) {
      const safeExt = IMAGE_EXTS.has(ext) ? ext : "jpg";
      const buf = Buffer.from(await file.arrayBuffer());
      assets.push(await processImageBuffer(slug, buf, originalName, file.type, safeExt));
    } else if (VIDEO_EXTS.has(ext) || file.type.startsWith("video/")) {
      const safeExt = VIDEO_EXTS.has(ext) ? ext : "mp4";
      if (file.size > config.maxVideoUploadBytes) {
        throw new StorageError(
          `Video exceeds max upload size (${Math.round(config.maxVideoUploadBytes / 1024 / 1024)} MB)`,
          413,
        );
      }
      const id = newAssetId();
      const storedFile = `${id}.${safeExt}`;
      const dest = path.join(galleryDir(slug), "videos", storedFile);
      const nodeStream = Readable.fromWeb(file.stream() as unknown as import("node:stream/web").ReadableStream);
      await pipeline(nodeStream, createWriteStream(dest));
      assets.push({
        id,
        originalName,
        storedFile,
        mimeType: file.type || MIME_BY_EXT[safeExt] || "video/mp4",
        sizeBytes: file.size,
        width: 1920,
        height: 1080,
        kind: "video",
        uploadedAt: new Date().toISOString(),
      });
    } else {
      throw new StorageError(`Unsupported file type: ${originalName}`, 400);
    }
  }

  return NextResponse.json({ assets }, { status: 201 });
});
