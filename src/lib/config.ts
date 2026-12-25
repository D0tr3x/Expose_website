import "server-only";
import path from "node:path";

function num(v: string | undefined): number | null {
  if (!v || !v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const config = {
  dataDir: path.resolve(process.env.DATA_DIR || "./data"),
  studioPassword: process.env.STUDIO_PASSWORD || "",
  sessionSecret: process.env.SESSION_SECRET || "",
  storageLimitBytes: num(process.env.STORAGE_LIMIT_BYTES),
  maxImageUploadBytes: num(process.env.MAX_IMAGE_UPLOAD_BYTES) ?? 50 * 1024 * 1024,
  maxVideoUploadBytes: num(process.env.MAX_VIDEO_UPLOAD_BYTES) ?? 1024 * 1024 * 1024,
};

export function assertSecrets() {
  if (!config.studioPassword) throw new Error("STUDIO_PASSWORD is not set (see .env.example).");
  if (config.sessionSecret.length < 32)
    throw new Error("SESSION_SECRET must be at least 32 characters (see .env.example).");
}
