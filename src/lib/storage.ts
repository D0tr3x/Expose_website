import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "./config";
import type {
  ContentBlock,
  GalleryInteractions,
  GalleryMeta,
  GalleryStatus,
  GallerySummary,
  MediaAsset,
  StudioStats,
} from "./types";

// ---------- paths & safety ----------

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MEDIA_TIERS = ["originals", "previews", "thumbs", "videos"] as const;
export type MediaTier = (typeof MEDIA_TIERS)[number];
const FILE_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]{1,8}$/;

export class StorageError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function galleriesRoot() {
  return path.join(config.dataDir, "galleries");
}

/** Resolve a path under DATA_DIR and refuse anything that escapes it. */
function safeJoin(...parts: string[]): string {
  const root = path.resolve(config.dataDir);
  const resolved = path.resolve(root, ...parts);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new StorageError("Invalid path", 400);
  }
  return resolved;
}

export function assertSlug(slug: string): string {
  if (typeof slug !== "string" || slug.length > 80 || !SLUG_RE.test(slug)) {
    throw new StorageError("Invalid gallery id", 400);
  }
  return slug;
}

export function galleryDir(slug: string) {
  return safeJoin("galleries", assertSlug(slug));
}

export function mediaPath(slug: string, tier: MediaTier, file: string) {
  if (!MEDIA_TIERS.includes(tier)) throw new StorageError("Invalid tier", 400);
  if (!FILE_RE.test(file)) throw new StorageError("Invalid file name", 400);
  return safeJoin("galleries", assertSlug(slug), tier, file);
}

// ---------- per-gallery async mutex ----------

const locks = new Map<string, Promise<unknown>>();

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const chain = prev.then(() => gate);
  locks.set(key, chain);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chain) locks.delete(key);
  }
}

// ---------- atomic JSON ----------

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

async function writeJsonAtomic(file: string, data: unknown) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  try {
    await fs.rename(tmp, file);
  } catch (e) {
    // Windows can briefly lock the target (e.g. antivirus); retry once.
    await new Promise((r) => setTimeout(r, 50));
    try {
      await fs.rename(tmp, file);
    } catch {
      await fs.rm(tmp, { force: true });
      throw e;
    }
  }
}

const emptyInteractions = (): GalleryInteractions => ({
  likes: {},
  photoComments: {},
  galleryComments: [],
});

// ---------- gallery CRUD ----------

export async function galleryExists(slug: string) {
  try {
    await fs.access(path.join(galleryDir(slug), "meta.json"));
    return true;
  } catch {
    return false;
  }
}

export async function readMeta(slug: string): Promise<GalleryMeta | null> {
  const meta = await readJson<GalleryMeta | null>(path.join(galleryDir(slug), "meta.json"), null);
  if (meta && typeof meta.disabled !== "boolean") meta.disabled = false;
  return meta;
}

export async function readDraft(slug: string) {
  return readJson<ContentBlock[]>(path.join(galleryDir(slug), "draft.json"), []);
}

export async function readLive(slug: string) {
  return readJson<ContentBlock[]>(path.join(galleryDir(slug), "live.json"), []);
}

export async function readInteractions(slug: string) {
  return readJson<GalleryInteractions>(
    path.join(galleryDir(slug), "interactions.json"),
    emptyInteractions(),
  );
}

export function slugify(input: string) {
  return (
    input
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "gallery"
  );
}

export async function createGallery(input: { title: string; shootDate?: string }) {
  const title = input.title.trim().slice(0, 200);
  if (!title) throw new StorageError("Title is required");
  const shootDate = (input.shootDate || new Date().toISOString().slice(0, 10)).slice(0, 10);

  return withLock("__create__", async () => {
    await fs.mkdir(galleriesRoot(), { recursive: true });
    const base = slugify(title);
    let slug = base;
    for (let i = 2; await galleryExists(slug); i++) slug = `${base}-${i}`;

    const dir = galleryDir(slug);
    await fs.mkdir(dir, { recursive: true });
    await Promise.all(MEDIA_TIERS.map((t) => fs.mkdir(path.join(dir, t), { recursive: true })));

    const now = new Date().toISOString();
    const meta: GalleryMeta = {
      slug,
      title,
      shootDate,
      passwordHash: null,
      heroAssetId: null,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      hasUnpublishedChanges: false,
      disabled: false,
    };
    await writeJsonAtomic(path.join(dir, "meta.json"), meta);
    await writeJsonAtomic(path.join(dir, "draft.json"), []);
    await writeJsonAtomic(path.join(dir, "live.json"), []);
    await writeJsonAtomic(path.join(dir, "interactions.json"), emptyInteractions());
    return meta;
  });
}

export async function updateMeta(
  slug: string,
  patch: Partial<
    Pick<GalleryMeta, "title" | "titleSize" | "shootDate" | "passwordHash" | "heroAssetId" | "disabled">
  >,
) {
  return withLock(slug, async () => {
    const meta = await readMeta(slug);
    if (!meta) throw new StorageError("Gallery not found", 404);
    const next: GalleryMeta = { ...meta, ...patch, updatedAt: new Date().toISOString() };
    await writeJsonAtomic(path.join(galleryDir(slug), "meta.json"), next);
    return next;
  });
}

export async function deleteGallery(slug: string) {
  return withLock(slug, async () => {
    if (!(await galleryExists(slug))) throw new StorageError("Gallery not found", 404);
    await fs.rm(galleryDir(slug), { recursive: true, force: true });
  });
}

export async function writeDraft(slug: string, blocks: ContentBlock[]) {
  return withLock(slug, async () => {
    const meta = await readMeta(slug);
    if (!meta) throw new StorageError("Gallery not found", 404);
    await writeJsonAtomic(path.join(galleryDir(slug), "draft.json"), blocks);
    await writeJsonAtomic(path.join(galleryDir(slug), "meta.json"), {
      ...meta,
      hasUnpublishedChanges: true,
      updatedAt: new Date().toISOString(),
    });
  });
}

/** Copy draft.json -> live.json. Never touches interactions.json. */
export async function publish(slug: string) {
  return withLock(slug, async () => {
    const meta = await readMeta(slug);
    if (!meta) throw new StorageError("Gallery not found", 404);
    const draft = await readDraft(slug);
    await writeJsonAtomic(path.join(galleryDir(slug), "live.json"), draft);
    const now = new Date().toISOString();
    const next: GalleryMeta = { ...meta, publishedAt: now, updatedAt: now, hasUnpublishedChanges: false };
    await writeJsonAtomic(path.join(galleryDir(slug), "meta.json"), next);
    return next;
  });
}

export async function mutateInteractions(
  slug: string,
  fn: (i: GalleryInteractions) => void,
): Promise<GalleryInteractions> {
  return withLock(`${slug}:interactions`, async () => {
    const file = path.join(galleryDir(slug), "interactions.json");
    const data = await readJson<GalleryInteractions>(file, emptyInteractions());
    fn(data);
    await writeJsonAtomic(file, data);
    return data;
  });
}

// ---------- assets & stats ----------

export function blockAssets(blocks: ContentBlock[]): MediaAsset[] {
  const out: MediaAsset[] = [];
  for (const b of blocks) {
    if (b.type === "grid") out.push(...b.assets);
    else if ((b.type === "image" || b.type === "video") && b.asset) out.push(b.asset);
  }
  return out;
}

async function dirSize(dir: string): Promise<number> {
  let total = 0;
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  await Promise.all(
    entries.map(async (e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSize(p);
      else if (e.isFile()) total += (await fs.stat(p)).size;
    }),
  );
  return total;
}

function statusOf(meta: GalleryMeta): GalleryStatus {
  if (!meta.publishedAt) return "draft";
  return meta.hasUnpublishedChanges ? "unpublished-changes" : "published";
}

function heroUrlFor(slug: string, meta: GalleryMeta, assets: MediaAsset[]): string | null {
  const images = assets.filter((a) => a.kind === "image");
  const hero = images.find((a) => a.id === meta.heroAssetId) ?? images[0];
  return hero ? `/api/media/${slug}/previews/${hero.id}.webp` : null;
}

export async function listGalleries(): Promise<GallerySummary[]> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(galleriesRoot(), { withFileTypes: true }))
      .filter((d) => d.isDirectory() && SLUG_RE.test(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }

  const rows = await Promise.all(
    names.map(async (slug): Promise<GallerySummary | null> => {
      const meta = await readMeta(slug);
      if (!meta) return null;
      const [draft, live, inter, size] = await Promise.all([
        readDraft(slug),
        readLive(slug),
        readInteractions(slug),
        dirSize(galleryDir(slug)),
      ]);
      const assets = blockAssets(draft);
      const liveAssets = blockAssets(live);
      const likeCount = Object.values(inter.likes).filter(Boolean).length;
      const commentCount =
        inter.galleryComments.length +
        Object.values(inter.photoComments).reduce((n, list) => n + list.length, 0);
      return {
        slug,
        title: meta.title,
        shootDate: meta.shootDate,
        status: statusOf(meta),
        hasPassword: !!meta.passwordHash,
        disabled: meta.disabled,
        photoCount: assets.filter((a) => a.kind === "image").length,
        videoCount: assets.filter((a) => a.kind === "video").length,
        storageBytes: size,
        heroUrl: heroUrlFor(slug, meta, assets.length ? assets : liveAssets),
        likeCount,
        commentCount,
        updatedAt: meta.updatedAt,
      };
    }),
  );

  return rows
    .filter((r): r is GallerySummary => r !== null)
    .sort((a, b) => (a.shootDate < b.shootDate ? 1 : a.shootDate > b.shootDate ? -1 : 0));
}

export async function getStudioStats(galleries?: GallerySummary[]): Promise<StudioStats> {
  const list = galleries ?? (await listGalleries());
  await fs.mkdir(config.dataDir, { recursive: true });
  const s = await fs.statfs(config.dataDir);
  const dataBytes = list.reduce((n, g) => n + g.storageBytes, 0);
  let totalBytes = Number(s.blocks) * Number(s.bsize);
  let freeBytes = Number(s.bavail) * Number(s.bsize);
  let usedBytes = totalBytes - freeBytes;
  if (config.storageLimitBytes) {
    totalBytes = config.storageLimitBytes;
    usedBytes = dataBytes;
    freeBytes = Math.max(0, Math.min(totalBytes - dataBytes, Number(s.bavail) * Number(s.bsize)));
  }
  const active = list.filter((g) => g.status !== "draft" && !g.disabled);
  return {
    disk: { usedBytes, freeBytes, totalBytes, dataBytes },
    totalGalleries: list.length,
    totalPhotos: list.reduce((n, g) => n + g.photoCount, 0),
    totalVideos: list.reduce((n, g) => n + g.videoCount, 0),
    activeLinks: active.length,
    passwordProtectedLinks: active.filter((g) => g.hasPassword).length,
    totalLikes: list.reduce((n, g) => n + g.likeCount, 0),
    totalComments: list.reduce((n, g) => n + g.commentCount, 0),
  };
}
