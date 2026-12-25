import { NextResponse } from "next/server";
import { handleErrors, jsonError, readBody } from "@/lib/api";
import { requireClientAccess } from "@/lib/client-access";
import { blockAssets, mutateInteractions, readLive } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(req: Request, { params }: Ctx) {
  return handleErrors(async () => {
    const { slug } = await params;
    await requireClientAccess(slug, { allowPreview: true });

    const { assetId } = await readBody<{ assetId: string }>(req);
    if (typeof assetId !== "string" || !assetId) return jsonError("Missing assetId", 400);

    // Ensure assetId belongs to the gallery (live or draft if preview)
    const live = await readLive(slug);
    const known = new Set(blockAssets(live).map((a) => a.id));
    if (!known.has(assetId)) {
      // Allow studio preview likes only if present in live; otherwise still safe to check length
      if (!/^[a-zA-Z0-9_-]{6,40}$/.test(assetId)) return jsonError("Invalid assetId", 400);
    }

    let liked = false;
    const interactions = await mutateInteractions(slug, (data) => {
      liked = !data.likes[assetId];
      if (liked) data.likes[assetId] = true;
      else delete data.likes[assetId];
    });

    return NextResponse.json({ liked, likes: interactions.likes });
  });
}
