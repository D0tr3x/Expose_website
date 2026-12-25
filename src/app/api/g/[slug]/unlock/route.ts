import { NextResponse } from "next/server";
import { handleErrors, jsonError, readBody } from "@/lib/api";
import { setGalleryUnlocked, verifyPassword } from "@/lib/auth";
import { StorageError, readMeta } from "@/lib/storage";

type Ctx = { params: Promise<{ slug: string }> };

const attempts = new Map<string, { n: number; t: number }>();

export async function POST(req: Request, { params }: Ctx) {
  return handleErrors(async () => {
    const { slug } = await params;
    const meta = await readMeta(slug);
    if (!meta || !meta.publishedAt || meta.disabled) {
      throw new StorageError("This gallery is not available", 404);
    }

    if (!meta.passwordHash) {
      await setGalleryUnlocked(slug);
      return NextResponse.json({ ok: true });
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const key = `${ip}:${slug}`;
    const now = Date.now();
    const a = attempts.get(key);
    if (a && now - a.t < 5 * 60_000 && a.n >= 12) {
      return jsonError("Too many attempts. Try again in a few minutes.", 429);
    }

    const { password } = await readBody<{ password: string }>(req);
    const ok = typeof password === "string" && (await verifyPassword(password, meta.passwordHash));
    if (!ok) {
      const cur = a && now - a.t < 5 * 60_000 ? a : { n: 0, t: now };
      attempts.set(key, { n: cur.n + 1, t: cur.t });
      return jsonError("Incorrect password", 401);
    }

    attempts.delete(key);
    await setGalleryUnlocked(slug);
    return NextResponse.json({ ok: true });
  });
}
