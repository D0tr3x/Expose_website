import { NextResponse } from "next/server";
import { handleErrors } from "@/lib/api";
import { requireClientAccess, stripCaptions } from "@/lib/client-access";
import { readDraft, readInteractions, readLive } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(req: Request, { params }: Ctx) {
  return handleErrors(async () => {
    const { slug } = await params;
    const url = new URL(req.url);
    const allowPreview = url.searchParams.get("preview") === "1";
    const { meta, isPreview } = await requireClientAccess(slug, { allowPreview });

    const [blocks, interactions] = await Promise.all([
      isPreview ? readDraft(slug) : readLive(slug),
      readInteractions(slug),
    ]);

    return NextResponse.json({
      meta: {
        slug: meta.slug,
        title: meta.title,
        shootDate: meta.shootDate,
        isPreview,
      },
      blocks: stripCaptions(blocks),
      interactions,
    });
  });
}
