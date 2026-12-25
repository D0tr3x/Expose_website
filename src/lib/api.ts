import "server-only";
import { NextResponse } from "next/server";
import { StorageError } from "./storage";
import { isStudioAuthed } from "./auth";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Wrap a route handler: studio auth check + uniform error responses. */
export function studioRoute<A extends unknown[]>(
  handler: (req: Request, ...args: A) => Promise<Response>,
) {
  return async (req: Request, ...args: A) => {
    if (!(await isStudioAuthed())) return jsonError("Unauthorized", 401);
    return handleErrors(() => handler(req, ...args));
  };
}

export async function handleErrors(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof StorageError) return jsonError(e.message, e.status);
    console.error(e);
    return jsonError("Server error", 500);
  }
}

export async function readBody<T>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}
