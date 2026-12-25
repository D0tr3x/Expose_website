"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GallerySummary, StudioStats } from "@/lib/types";
import { formatBytes, formatShootDate, plural } from "@/lib/format";
import { CheckIcon, ExternalLinkIcon, HeartIcon } from "@/components/Icons";

type ModalState =
  | { kind: "new" }
  | { kind: "password"; g: GallerySummary }
  | { kind: "delete"; g: GallerySummary }
  | { kind: "feedback"; g: GallerySummary }
  | null;

async function api(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export default function Dashboard({
  galleries,
  stats,
}: {
  galleries: GallerySummary[];
  stats: StudioStats;
}) {
  const router = useRouter();
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  async function copyLink(g: GallerySummary) {
    const url = `${window.location.origin}/g/${g.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  async function toggleDisabled(g: GallerySummary) {
    try {
      await api(`/api/studio/galleries/${g.slug}`, "PATCH", { disabled: !g.disabled });
      setToast(g.disabled ? "Link enabled" : "Link disabled");
      router.refresh();
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  const { disk } = stats;
  const usedPct = disk.totalBytes ? Math.min(100, (disk.usedBytes / disk.totalBytes) * 100) : 0;

  return (
    <div className="container">
      <header className="studio-top">
        <Link href="/studio" className="wordmark">
          Studio
        </Link>
        <div className="studio-top-actions">
          <button className="btn btn-solid" onClick={() => setModal({ kind: "new" })}>
            + New Gallery
          </button>
          <button className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <section className="stats" aria-label="Studio summary">
        <div className="stat">
          <div className="stat-label">Storage space left</div>
          <div className="stat-value">{formatBytes(disk.freeBytes)}</div>
          <div className="meter" aria-hidden>
            <span style={{ width: `${usedPct}%` }} />
          </div>
          <div className="stat-note">
            {formatBytes(disk.usedBytes)} used · {formatBytes(disk.freeBytes)} free of{" "}
            {formatBytes(disk.totalBytes)}
            {disk.dataBytes > 0 && <> · galleries {formatBytes(disk.dataBytes)}</>}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Galleries</div>
          <div className="stat-value">{stats.totalGalleries}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Photos</div>
          <div className="stat-value">{stats.totalPhotos}</div>
          {stats.totalVideos > 0 && <div className="stat-note">+ {plural(stats.totalVideos, "video")}</div>}
        </div>
        <div className="stat">
          <div className="stat-label">Active links</div>
          <div className="stat-value">{stats.activeLinks}</div>
          <div className="stat-note">{stats.passwordProtectedLinks} password-protected</div>
        </div>
        <div className="stat">
          <div className="stat-label">Client activity</div>
          <div className="stat-value small">
            {plural(stats.totalLikes, "like")}
            <br />
            {plural(stats.totalComments, "comment")}
          </div>
        </div>
      </section>

      {galleries.length === 0 ? (
        <div className="empty-state">
          <p>No galleries yet.</p>
          <button className="btn" onClick={() => setModal({ kind: "new" })}>
            + New Gallery
          </button>
        </div>
      ) : (
        <div className="gallery-list">
          {galleries.map((g) => (
            <article key={g.slug}>
              <Link
                href={`/studio/${g.slug}`}
                className={`hero${g.disabled ? " is-disabled" : ""}`}
                aria-label={`Edit ${g.title}`}
              >
                {g.heroUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.heroUrl} alt="" loading="lazy" />
                ) : (
                  <span className="hero-empty">No photos yet · Open editor</span>
                )}
              </Link>
              <div className="strip">
                <div className="strip-main">
                  <h2 className="strip-title">{g.title}</h2>
                  <div className="strip-meta">
                    {plural(g.photoCount, "photo")}
                    {g.videoCount > 0 && <>, {plural(g.videoCount, "video")}</>}
                    <span className="sep">·</span>
                    {formatShootDate(g.shootDate)}
                    <span className="sep">·</span>
                    {formatBytes(g.storageBytes)}
                  </div>
                </div>
                <div className="strip-actions">
                  <StatusBadge g={g} />
                  <button className="link-btn" onClick={() => setModal({ kind: "password", g })}>
                    {g.hasPassword ? (
                      <>
                        Password <CheckIcon size={12} />
                      </>
                    ) : (
                      "Set password"
                    )}
                  </button>
                  <button className="link-btn" onClick={() => copyLink(g)}>
                    Copy link
                  </button>
                  <button className="link-btn" onClick={() => setModal({ kind: "feedback", g })}>
                    <HeartIcon size={12} /> {g.likeCount} · {plural(g.commentCount, "comment")}
                  </button>
                  <button className="link-btn muted" onClick={() => toggleDisabled(g)}>
                    {g.disabled ? "Enable link" : "Disable link"}
                  </button>
                  <Link className="link-btn" href={`/studio/${g.slug}`}>
                    Edit
                  </Link>
                  <a className="link-btn" href={`/g/${g.slug}`} target="_blank" rel="noreferrer">
                    Open live <ExternalLinkIcon size={11} />
                  </a>
                  <button className="link-btn danger" onClick={() => setModal({ kind: "delete", g })}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modal?.kind === "new" && (
        <NewGalleryModal
          onClose={() => setModal(null)}
          onCreated={(slug) => {
            setModal(null);
            router.push(`/studio/${slug}`);
          }}
        />
      )}
      {modal?.kind === "password" && (
        <PasswordModal
          g={modal.g}
          onClose={() => setModal(null)}
          onSaved={(msg) => {
            setModal(null);
            setToast(msg);
            router.refresh();
          }}
        />
      )}
      {modal?.kind === "delete" && (
        <DeleteModal
          g={modal.g}
          onClose={() => setModal(null)}
          onDeleted={() => {
            setModal(null);
            setToast("Gallery deleted");
            router.refresh();
          }}
        />
      )}
      {modal?.kind === "feedback" && <FeedbackModal g={modal.g} onClose={() => setModal(null)} />}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ g }: { g: GallerySummary }) {
  if (g.disabled) return <span className="status disabled">Link disabled</span>;
  const label =
    g.status === "published" ? "Published" : g.status === "unpublished-changes" ? "Unpublished changes" : "Draft";
  return <span className={`status ${g.status}`}>{label}</span>;
}

// ---------- modals ----------

function Modal({
  children,
  onClose,
  wide,
}: {
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}

function NewGalleryModal({ onClose, onCreated }: { onClose: () => void; onCreated: (slug: string) => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { slug } = await api("/api/studio/galleries", "POST", { title, shootDate: date });
      onCreated(slug);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <form onSubmit={submit}>
        <h2>New gallery</h2>
        <p className="sub">You can change these later.</p>
        <div className="field">
          <label className="label" htmlFor="ng-title">
            Title
          </label>
          <input
            id="ng-title"
            className="input"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Anna & Mark — Wedding"
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="ng-date">
            Shoot date
          </label>
          <input id="ng-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <p className="error-text">{error}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-solid" disabled={busy || !title.trim()}>
            Create
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordModal({
  g,
  onClose,
  onSaved,
}: {
  g: GallerySummary;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(value: string | null) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/studio/galleries/${g.slug}`, "PATCH", { password: value });
      onSaved(value === null ? "Password removed" : "Password saved");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(password);
        }}
      >
        <h2>Gallery password</h2>
        <p className="sub">
          {g.title} — {g.hasPassword ? "currently protected." : "currently open to anyone with the link."}
        </p>
        <div className="field">
          <label className="label" htmlFor="pw">
            {g.hasPassword ? "New password" : "Password"}
          </label>
          <input
            id="pw"
            className="input"
            type="text"
            autoFocus
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <p className="error-text">{error}</p>
        <div className="modal-actions">
          {g.hasPassword && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ color: "var(--red)", marginRight: "auto" }}
              disabled={busy}
              onClick={() => save(null)}
            >
              Remove password
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-solid" disabled={busy || password.length < 4}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteModal({ g, onClose, onDeleted }: { g: GallerySummary; onClose: () => void; onDeleted: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await api(`/api/studio/galleries/${g.slug}`, "DELETE");
      onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2>Delete gallery?</h2>
      <p className="sub">
        “{g.title}” and all of its {plural(g.photoCount + g.videoCount, "file")} ({formatBytes(g.storageBytes)}), likes
        and comments will be permanently removed from disk. This cannot be undone.
      </p>
      <p className="error-text">{error}</p>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={confirm} disabled={busy}>
          Delete gallery
        </button>
      </div>
    </Modal>
  );
}

interface FeedbackData {
  likes: { assetId: string; originalName: string; thumbUrl: string | null }[];
  photoComments: {
    assetId: string;
    originalName: string;
    thumbUrl: string | null;
    comments: { id: string; author?: string; text: string; createdAt: string }[];
  }[];
  galleryComments: { id: string; author?: string; text: string; createdAt: string }[];
}

function FeedbackModal({ g, onClose }: { g: GallerySummary; onClose: () => void }) {
  const [data, setData] = useState<FeedbackData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/studio/galleries/${g.slug}/interactions`, "GET")
      .then(setData)
      .catch((e) => setError(e.message));
  }, [g.slug]);

  const when = (iso: string) => new Date(iso).toLocaleString();

  return (
    <Modal onClose={onClose} wide>
      <h2>Client feedback</h2>
      <p className="sub">{g.title}</p>
      {error && <p className="error-text">{error}</p>}
      {!data && !error && <p className="fb-empty">Loading…</p>}
      {data && (
        <>
          <div className="fb-section">
            <h3>Liked ({data.likes.length})</h3>
            {data.likes.length === 0 ? (
              <p className="fb-empty">No likes yet.</p>
            ) : (
              <div className="fb-likes">
                {data.likes.map((l) => (
                  <div className="fb-like" key={l.assetId}>
                    {l.thumbUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.thumbUrl} alt="" loading="lazy" />
                    ) : (
                      <div className="fb-thumb" />
                    )}
                    <span title={l.originalName}>{l.originalName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="fb-section">
            <h3>Photo comments</h3>
            {data.photoComments.length === 0 ? (
              <p className="fb-empty">No photo comments yet.</p>
            ) : (
              data.photoComments.map((p) => (
                <div className="fb-photo" key={p.assetId}>
                  {p.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="fb-thumb" src={p.thumbUrl} alt="" loading="lazy" />
                  ) : (
                    <div className="fb-thumb" />
                  )}
                  <div>
                    <div className="fb-comment">
                      <small>{p.originalName}</small>
                    </div>
                    {p.comments.map((c) => (
                      <div className="fb-comment" key={c.id}>
                        {c.text}
                        <small>
                          {c.author ? `${c.author} · ` : ""}
                          {when(c.createdAt)}
                        </small>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="fb-section">
            <h3>Gallery notes</h3>
            {data.galleryComments.length === 0 ? (
              <p className="fb-empty">No general notes yet.</p>
            ) : (
              data.galleryComments.map((c) => (
                <div className="fb-comment" key={c.id} style={{ padding: "10px 0", borderTop: "1px solid var(--hairline)" }}>
                  {c.text}
                  <small>
                    {c.author ? `${c.author} · ` : ""}
                    {when(c.createdAt)}
                  </small>
                </div>
              ))
            )}
          </div>
        </>
      )}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
