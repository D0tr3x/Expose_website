import { NextResponse } from "next/server";
import { checkStudioPassword, setStudioSession } from "@/lib/auth";
import { jsonError, readBody } from "@/lib/api";

// Tiny in-memory brute-force brake: max 10 attempts / 5 min per IP.
const attempts = new Map<string, { n: number; t: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && now - a.t < 5 * 60_000 && a.n >= 10) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const { password } = await readBody<{ password: string }>(req);
  let ok = false;
  try {
    ok = typeof password === "string" && checkStudioPassword(password);
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }

  if (!ok) {
    const cur = a && now - a.t < 5 * 60_000 ? a : { n: 0, t: now };
    attempts.set(ip, { n: cur.n + 1, t: cur.t });
    return jsonError("Incorrect password", 401);
  }
  attempts.delete(ip);
  await setStudioSession();
  return NextResponse.json({ ok: true });
}
