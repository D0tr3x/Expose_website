import { NextResponse } from "next/server";
import { jsonError, readBody, studioRoute } from "@/lib/api";
import { writeDraft } from "@/lib/storage";
import type { ContentBlock } from "@/lib/types";

type Ctx = { params: Promise<{ slug: string }> };

const VALID_TYPES = new Set(["image", "grid", "video", "text"]);

function isValidBlock(b: unknown): b is ContentBlock {
  if (!b || typeof b !== "object") return false;
  const obj = b as Record<string, unknown>;
  if (typeof obj.id !== "string" || !obj.id) return false;
  if (typeof obj.type !== "string" || !VALID_TYPES.has(obj.type)) return false;
  if (obj.type === "grid" && !Array.isArray(obj.assets)) return false;
  if (obj.type === "text" && typeof obj.html !== "string") return false;
  return true;
}

export const PUT = studioRoute(async (req: Request, { params }: Ctx) => {
  const { slug } = await params;
  const body = await readBody<{ blocks: ContentBlock[] }>(req);
  if (!Array.isArray(body.blocks) || !body.blocks.every(isValidBlock)) {
    return jsonError("Invalid blocks payload", 400);
  }
  await writeDraft(slug, body.blocks);
  return NextResponse.json({ ok: true });
});
