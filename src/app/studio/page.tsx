import { redirect } from "next/navigation";
import { isStudioAuthed } from "@/lib/auth";
import { getStudioStats, listGalleries } from "@/lib/storage";
import Dashboard from "./Dashboard";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  if (!(await isStudioAuthed())) redirect("/login");
  const galleries = await listGalleries();
  const stats = await getStudioStats(galleries);
  return <Dashboard galleries={galleries} stats={stats} />;
}
