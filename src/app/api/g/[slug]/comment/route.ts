import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { handleErrors, jsonError, readBody } from "@/lib/api";
import { requireClientAccess } from "@/lib/client-access";
import { mutateInteractions } from "@/lib/storage";
import type { ClientComment } from "@/lib/types";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(req: Request, { params }: Ctx) {
  return handleErrors(async () => {
    const { slug } = await params;
    await requireClientAccess(slug, { allowPreview: true });

    const body = await readBody<{ assetId?: string | null; author?: string; text: string }>(req);
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return jsonError("Comment cannot be empty", 400);
    if (text.length > 2000) return jsonError("Comment is too long (max 2000 characters)", 400);

    const author =
      typeof body.author === "string" && body.author.trim()
        ? body.author.trim().slice(0, 80)
        : undefined;

    const assetId =
      typeof body.assetId === "string" && body.assetId.trim() ? body.assetId.trim() : null;
    if (assetId && !/^[a-zA-Z0-9_-]{6,40}$/.test(assetId)) {
      return jsonError("Invalid assetId", 400);
    }

    const comment: ClientComment = {
      id: crypto.randomBytes(6).toString("hex"),
      ...(author ? { author } : {}),
      text,
      createdAt: new Date().toISOString(),
    };

    const interactions = await mutateInteractions(slug, (data) => {
      if (assetId) {
        if (!data.photoComments[assetId]) data.photoComments[assetId] = [];
        data.photoComments[assetId].push(comment);
      } else {
        data.galleryComments.push(comment);
      }
    });

    return NextResponse.json({ comment, interactions }, { status: 201 });
  });
}
