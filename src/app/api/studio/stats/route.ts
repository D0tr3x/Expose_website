import { NextResponse } from "next/server";
import { studioRoute } from "@/lib/api";
import { getStudioStats } from "@/lib/storage";

export const GET = studioRoute(async () => NextResponse.json(await getStudioStats()));
