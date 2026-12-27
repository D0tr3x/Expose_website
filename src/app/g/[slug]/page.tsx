import type { Metadata } from "next";
import { isGalleryUnlocked, isStudioAuthed } from "@/lib/auth";
import { stripCaptions } from "@/lib/client-access";
import { SLUG_RE, readDraft, readInteractions, readLive, readMeta } from "@/lib/storage";
import PasswordGate from "./PasswordGate";
import ClientGallery from "./ClientGallery";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return { title: "Gallery" };
  const meta = await readMeta(slug);
  return {
    title: meta && !meta.disabled ? meta.title : "Gallery",
    robots: { index: false, follow: false },
  };
}

function Unavailable() {
  return (
    <main className="login-wrap">
      <div className="login">
        <h1>Unavailable</h1>
        <p style={{ fontSize: 14, color: "var(--muted)", margin: 0 }}>
          This gallery is not available.
        </p>
      </div>
    </main>
  );
}

export default async function GalleryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { preview } = await searchParams;

  if (!SLUG_RE.test(slug)) return <Unavailable />;
  const meta = await readMeta(slug);
  if (!meta) return <Unavailable />;

  const isPreview = preview === "1" && (await isStudioAuthed());

  if (!isPreview) {
    if (!meta.publishedAt || meta.disabled) return <Unavailable />;
    if (meta.passwordHash && !(await isGalleryUnlocked(slug))) {
      return <PasswordGate slug={slug} title={meta.title} />;
    }
  }

  const [rawBlocks, interactions] = await Promise.all([
    isPreview ? readDraft(slug) : readLive(slug),
    readInteractions(slug),
  ]);

  return (
    <ClientGallery
      slug={meta.slug}
      title={meta.title}
      titleSize={meta.titleSize ?? "md"}
      shootDate={meta.shootDate}
      isPreview={isPreview}
      blocks={stripCaptions(rawBlocks)}
      initialInteractions={interactions}
    />
  );
}
