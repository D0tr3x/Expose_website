import "server-only";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { config, assertSecrets } from "./config";

const scrypt = promisify(crypto.scrypt) as (
  pw: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const STUDIO_COOKIE = "studio_session";
const STUDIO_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// ---------- password hashing (gallery passwords) ----------

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, keyHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function checkStudioPassword(password: string): boolean {
  assertSecrets();
  return safeEqualStrings(password, config.studioPassword);
}

// ---------- signed tokens ----------

function sign(payload: string): string {
  return crypto.createHmac("sha256", config.sessionSecret).update(payload).digest("base64url");
}

export function createToken(subject: string, maxAgeSec: number): string {
  assertSecrets();
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec;
  const payload = `${subject}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token: string | undefined, subject: string): boolean {
  if (!token || !config.sessionSecret) return false;
  const idx = token.lastIndexOf(".");
  if (idx < 0) return false;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = sign(payload);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const dot = payload.lastIndexOf(".");
  const sub = payload.slice(0, dot);
  const exp = Number(payload.slice(dot + 1));
  return sub === subject && Number.isFinite(exp) && exp > Date.now() / 1000;
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  path: "/",
};

// ---------- studio session ----------

export async function isStudioAuthed(): Promise<boolean> {
  const jar = await cookies();
  return verifyToken(jar.get(STUDIO_COOKIE)?.value, "studio");
}

export async function setStudioSession() {
  const jar = await cookies();
  jar.set(STUDIO_COOKIE, createToken("studio", STUDIO_MAX_AGE), {
    ...cookieBase,
    maxAge: STUDIO_MAX_AGE,
  });
}

export async function clearStudioSession() {
  const jar = await cookies();
  jar.set(STUDIO_COOKIE, "", { ...cookieBase, maxAge: 0 });
}

// ---------- per-gallery unlock (used by client gallery) ----------

export function galleryCookieName(slug: string) {
  return `g_${slug}`;
}

export async function isGalleryUnlocked(slug: string): Promise<boolean> {
  const jar = await cookies();
  return verifyToken(jar.get(galleryCookieName(slug))?.value, `gallery:${slug}`);
}

export async function setGalleryUnlocked(slug: string) {
  const jar = await cookies();
  const maxAge = 60 * 60 * 24 * 30;
  jar.set(galleryCookieName(slug), createToken(`gallery:${slug}`, maxAge), {
    ...cookieBase,
    maxAge,
  });
}
