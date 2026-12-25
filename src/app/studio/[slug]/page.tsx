import { notFound, redirect } from "next/navigation";
import { isStudioAuthed } from "@/lib/auth";
import { SLUG_RE, readDraft, readMeta } from "@/lib/storage";
import GalleryEditor from "./GalleryEditor";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isStudioAuthed())) redirect("/login");
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();

  const meta = await readMeta(slug);
  if (!meta) notFound();
  const draft = await readDraft(slug);

  const { passwordHash, ...rest } = meta;
  return (
    <GalleryEditor
      initialMeta={{ ...rest, hasPassword: !!passwordHash }}
      initialBlocks={draft}
    />
  );
}
