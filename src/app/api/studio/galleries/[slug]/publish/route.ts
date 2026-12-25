import { NextResponse } from "next/server";
import { studioRoute } from "@/lib/api";
import { publish } from "@/lib/storage";
import { cleanupOrphanMedia } from "@/lib/media-cleanup";

type Ctx = { params: Promise<{ slug: string }> };

export const POST = studioRoute(async (_req: Request, { params }: Ctx) => {
  const { slug } = await params;
  const meta = await publish(slug);
  // Safe cleanup: only removes files unreferenced in BOTH draft.json and live.json
  const cleaned = await cleanupOrphanMedia(slug);
  const { passwordHash, ...publicMeta } = meta;
  return NextResponse.json({
    meta: { ...publicMeta, hasPassword: !!passwordHash },
    cleaned,
  });
});
