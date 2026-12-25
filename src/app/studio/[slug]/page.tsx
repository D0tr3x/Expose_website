import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isStudioAuthed } from "@/lib/auth";
import { SLUG_RE, readMeta } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Placeholder until Phase 4 (row-based editor).
export default async function EditorPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isStudioAuthed())) redirect("/login");
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  const meta = await readMeta(slug);
  if (!meta) notFound();
  return (
    <div className="container">
      <header className="studio-top">
        <Link href="/studio" className="link-btn">
          ← Studio
        </Link>
      </header>
      <div className="empty-state">
        <p style={{ color: "var(--text)", fontSize: 18 }}>{meta.title}</p>
        <p>The row-based editor arrives in Phase 4.</p>
      </div>
    </div>
  );
}
