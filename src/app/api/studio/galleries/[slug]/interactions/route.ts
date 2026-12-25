import { NextResponse } from "next/server";
import { studioRoute } from "@/lib/api";
import { StorageError, blockAssets, readDraft, readInteractions, readLive, readMeta } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

/** Client likes & comments for the studio feedback viewer, with asset info attached. */
export const GET = studioRoute(async (_req: Request, { params }: Ctx) => {
  const { slug } = await params;
  if (!(await readMeta(slug))) throw new StorageError("Gallery not found", 404);
  const [inter, draft, live] = await Promise.all([readInteractions(slug), readDraft(slug), readLive(slug)]);
  const assets = new Map([...blockAssets(draft), ...blockAssets(live)].map((a) => [a.id, a]));
  const info = (id: string) => {
    const a = assets.get(id);
    return {
      assetId: id,
      originalName: a?.originalName ?? "(removed)",
      thumbUrl: a && a.kind === "image" ? `/api/media/${slug}/thumbs/${a.id}.webp` : null,
    };
  };
  return NextResponse.json({
    likes: Object.entries(inter.likes)
      .filter(([, v]) => v)
      .map(([id]) => info(id)),
    photoComments: Object.entries(inter.photoComments)
      .filter(([, list]) => list.length)
      .map(([id, comments]) => ({ ...info(id), comments })),
    galleryComments: inter.galleryComments,
  });
});
