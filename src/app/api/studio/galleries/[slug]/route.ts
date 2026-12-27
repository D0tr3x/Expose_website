import { NextResponse } from "next/server";
import { jsonError, readBody, studioRoute } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import {
  StorageError,
  deleteGallery,
  readDraft,
  readLive,
  readMeta,
  updateMeta,
} from "@/lib/storage";
import type { GalleryMeta } from "@/lib/types";

type Ctx = { params: Promise<{ slug: string }> };

function publicMeta(meta: GalleryMeta) {
  const { passwordHash, ...rest } = meta;
  return { ...rest, hasPassword: !!passwordHash };
}

export const GET = studioRoute(async (_req: Request, { params }: Ctx) => {
  const { slug } = await params;
  const meta = await readMeta(slug);
  if (!meta) throw new StorageError("Gallery not found", 404);
  const [draft, live] = await Promise.all([readDraft(slug), readLive(slug)]);
  return NextResponse.json({ meta: publicMeta(meta), draft, live });
});

export const PATCH = studioRoute(async (req: Request, { params }: Ctx) => {
  const { slug } = await params;
  const body = await readBody<{
    title: string;
    titleSize: "sm" | "md" | "lg";
    shootDate: string;
    password: string | null;
    heroAssetId: string | null;
    disabled: boolean;
  }>(req);

  const patch: Partial<GalleryMeta> = {};
  if (typeof body.title === "string") {
    const t = body.title.trim();
    if (!t) return jsonError("Title cannot be empty");
    patch.title = t.slice(0, 200);
  }
  if (body.titleSize === "sm" || body.titleSize === "md" || body.titleSize === "lg") {
    patch.titleSize = body.titleSize;
  }
  if (typeof body.shootDate === "string") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.shootDate)) return jsonError("Invalid date");
    patch.shootDate = body.shootDate;
  }
  if (body.password === null) patch.passwordHash = null;
  else if (typeof body.password === "string") {
    if (body.password.length < 4) return jsonError("Password must be at least 4 characters");
    patch.passwordHash = await hashPassword(body.password);
  }
  if (body.heroAssetId === null || typeof body.heroAssetId === "string")
    patch.heroAssetId = body.heroAssetId;
  if (typeof body.disabled === "boolean") patch.disabled = body.disabled;

  const meta = await updateMeta(slug, patch);
  return NextResponse.json({ meta: publicMeta(meta) });
});

export const DELETE = studioRoute(async (_req: Request, { params }: Ctx) => {
  const { slug } = await params;
  await deleteGallery(slug);
  return NextResponse.json({ ok: true });
});
