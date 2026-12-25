import { NextResponse } from "next/server";
import { readBody, studioRoute } from "@/lib/api";
import { createGallery, listGalleries } from "@/lib/storage";

export const GET = studioRoute(async () => NextResponse.json(await listGalleries()));

export const POST = studioRoute(async (req) => {
  const body = await readBody<{ title: string; shootDate: string }>(req);
  const shootDate =
    typeof body.shootDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.shootDate)
      ? body.shootDate
      : undefined;
  const meta = await createGallery({ title: String(body.title ?? ""), shootDate });
  return NextResponse.json({ slug: meta.slug }, { status: 201 });
});
