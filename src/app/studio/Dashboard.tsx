"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GallerySummary, StudioStats } from "@/lib/types";
import { formatBytes, formatShootDate, plural } from "@/lib/format";
import {
  CheckIcon,
  ExternalLinkIcon,
  FolderIcon,
  GripIcon,
  HardDriveIcon,
  HeartIcon,
  ImageIcon,
  LinkIcon,
  PlusIcon,
} from "@/components/Icons";

type StatId = "storage" | "galleries" | "photos" | "links" | "activity";
const DEFAULT_STAT_ORDER: StatId[] = ["storage", "galleries", "photos", "links", "activity"];
const STAT_ORDER_KEY = "oxide-studio-stat-order";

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
  const [statOrder, setStatOrder] = useState<StatId[]>(DEFAULT_STAT_ORDER);
  const [drag, setDrag] = useState<{
    id: StatId;
    x: number;
    y: number;
    w: number;
    h: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const cardEls = useRef<Map<StatId, HTMLDivElement>>(new Map());
  const prevRects = useRef<Map<StatId, DOMRect>>(new Map());

  // Restore saved stat card order
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STAT_ORDER_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StatId[];
      if (
        Array.isArray(parsed) &&
        parsed.length === DEFAULT_STAT_ORDER.length &&
        DEFAULT_STAT_ORDER.every((id) => parsed.includes(id))
      ) {
        setStatOrder(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // FLIP animation: smoothly glide neighboring stat cards into their new slots
  useLayoutEffect(() => {
    if (prevRects.current.size === 0) return;
    const oldRects = prevRects.current;
    prevRects.current = new Map();

    for (const [id, el] of cardEls.current.entries()) {
      if (drag && drag.id === id) continue;
      const old = oldRects.get(id);
      if (!old) continue;
      const now = el.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;

      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      void el.offsetWidth; // force reflow
      el.style.transition = "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0, 0, 0)";
    }
  }, [statOrder, drag]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  function snapshotRects() {
    const map = new Map<StatId, DOMRect>();
    for (const [id, el] of cardEls.current.entries()) {
      map.set(id, el.getBoundingClientRect());
    }
    prevRects.current = map;
  }

  function startStatDrag(id: StatId, e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const el = cardEls.current.get(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    let active = false;

    function onMove(ev: PointerEvent) {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        active = true;
      }
      setDrag({
        id,
        x: ev.clientX - offsetX,
        y: ev.clientY - offsetY,
        w: rect.width,
        h: rect.height,
        offsetX,
        offsetY,
      });

      // Find which card the pointer is currently over
      for (const [otherId, otherEl] of cardEls.current.entries()) {
        if (otherId === id) continue;
        const r = otherEl.getBoundingClientRect();
        if (
          ev.clientX >= r.left &&
          ev.clientX <= r.right &&
          ev.clientY >= r.top &&
          ev.clientY <= r.bottom
        ) {
          snapshotRects();
          setStatOrder((prev) => {
            const fromIdx = prev.indexOf(id);
            const toIdx = prev.indexOf(otherId);
            if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
            const next = [...prev];
            const [picked] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, picked);
            try {
              localStorage.setItem(STAT_ORDER_KEY, JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
          break;
        }
      }
    }

    function onUp() {
      setDrag(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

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

  function renderStatCard(id: StatId) {
    if (id === "storage") {
      return (
        <>
          <div className="stat-head">
            <span className="stat-icon">
              <HardDriveIcon size={15} />
            </span>
            <span className="stat-label">Storage Left</span>
          </div>
          <div className="stat-value">{formatBytes(disk.freeBytes)}</div>
          <div className="meter" aria-hidden>
            <span style={{ width: `${usedPct}%` }} />
          </div>
          <div className="stat-foot">
            <span>
              {formatBytes(disk.usedBytes)} used of {formatBytes(disk.totalBytes)}
            </span>
          </div>
        </>
      );
    }
    if (id === "galleries") {
      return (
        <>
          <div className="stat-head">
            <span className="stat-icon">
              <FolderIcon size={15} />
            </span>
            <span className="stat-label">Galleries</span>
          </div>
          <div className="stat-value">{stats.totalGalleries}</div>
          <div className="stat-foot">
            <span className="stat-chip">
              {disk.dataBytes > 0 ? `${formatBytes(disk.dataBytes)} on disk` : "Local storage"}
            </span>
          </div>
        </>
      );
    }
    if (id === "photos") {
      return (
        <>
          <div className="stat-head">
            <span className="stat-icon">
              <ImageIcon size={15} />
            </span>
            <span className="stat-label">Photos</span>
          </div>
          <div className="stat-value">{stats.totalPhotos}</div>
          <div className="stat-foot">
            <span className="stat-chip">
              {stats.totalVideos > 0 ? `+ ${plural(stats.totalVideos, "video")}` : "Full resolution"}
            </span>
          </div>
        </>
      );
    }
    if (id === "links") {
      return (
        <>
          <div className="stat-head">
            <span className="stat-icon">
              <LinkIcon size={15} />
            </span>
            <span className="stat-label">Active Links</span>
          </div>
          <div className="stat-value">{stats.activeLinks}</div>
          <div className="stat-foot">
            <span className="stat-chip is-green">{stats.passwordProtectedLinks} protected</span>
          </div>
        </>
      );
    }
    return (
      <>
        <div className="stat-head">
          <span className="stat-icon">
            <HeartIcon size={15} />
          </span>
          <span className="stat-label">Client Activity</span>
        </div>
        <div className="stat-value">{stats.totalLikes}</div>
        <div className="stat-foot">
          <span className="stat-chip">{plural(stats.totalComments, "comment")}</span>
        </div>
      </>
    );
  }

  return (
    <div className="container">
      <header className="studio-top">
        <Link href="/studio" className="wordmark">
          Home
        </Link>
        <div className="studio-top-actions">
          <button className="btn-primary" onClick={() => setModal({ kind: "new" })}>
            <PlusIcon size={14} /> New Gallery
          </button>
          <button className="btn-secondary" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <section className="stats-grid" aria-label="Studio summary (drag cards to reorder)">
        {statOrder.map((id) => {
          const isPlaceholder = drag?.id === id;
          return (
            <div
              key={id}
              ref={(el) => {
                if (el) cardEls.current.set(id, el);
                else cardEls.current.delete(id);
              }}
              className={`stat-card${isPlaceholder ? " is-placeholder" : ""}`}
              onPointerDown={(e) => startStatDrag(id, e)}
              title="Drag to reorder"
            >
              <span className="stat-grip" aria-hidden="true">
                <GripIcon size={13} />
              </span>
              {renderStatCard(id)}
            </div>
          );
        })}
      </section>

      {drag && (
        <div
          className="stat-card is-floating"
          style={{
            left: drag.x,
            top: drag.y,
            width: drag.w,
            height: drag.h,
          }}
          aria-hidden="true"
        >
          <span className="stat-grip is-visible">
            <GripIcon size={13} />
          </span>
          {renderStatCard(drag.id)}
        </div>
      )}

      {galleries.length === 0 ? (
        <div className="empty-state">
          <p>No galleries yet.</p>
          <button className="btn-primary" onClick={() => setModal({ kind: "new" })}>
            <PlusIcon size={14} /> New Gallery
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
                  <div className="strip-title-row">
                    <h2 className="strip-title">{g.title}</h2>
                    <StatusBadge g={g} />
                  </div>
                  <div className="strip-meta">
                    <span>
                      {plural(g.photoCount, "photo")}
                      {g.videoCount > 0 && `, ${plural(g.videoCount, "video")}`}
                    </span>
                    <span className="sep">·</span>
                    <span>{formatShootDate(g.shootDate)}</span>
                    <span className="sep">·</span>
                    <span>{formatBytes(g.storageBytes)}</span>
                  </div>
                </div>
                <div className="strip-actions">
                  <button className="strip-pill" onClick={() => setModal({ kind: "password", g })}>
                    {g.hasPassword ? (
                      <>
                        Password <CheckIcon size={12} />
                      </>
                    ) : (
                      "Password"
                    )}
                  </button>
                  <button className="strip-pill" onClick={() => copyLink(g)}>
                    Copy link
                  </button>
                  <button className="strip-pill" onClick={() => setModal({ kind: "feedback", g })}>
                    <HeartIcon size={13} /> {g.likeCount} · {g.commentCount}
                  </button>
                  <button className="strip-pill is-muted" onClick={() => toggleDisabled(g)}>
                    {g.disabled ? "Enable" : "Disable"}
                  </button>
                  <a className="strip-pill is-ext" href={`/g/${g.slug}`} target="_blank" rel="noreferrer">
                    Live <ExternalLinkIcon size={12} />
                  </a>
                  <Link className="strip-pill is-primary" href={`/studio/${g.slug}`}>
                    Edit
                  </Link>
                  <button className="strip-pill is-danger" onClick={() => setModal({ kind: "delete", g })}>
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
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy || !title.trim()}>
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
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          {g.hasPassword && (
            <button
              type="button"
              className="link-btn danger"
              style={{ marginRight: "auto" }}
              disabled={busy}
              onClick={() => save(null)}
            >
              Remove password
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy || password.length < 4}>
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
      {error && <p className="error-text">{error}</p>}
      <div className="modal-actions">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-danger-solid" onClick={confirm} disabled={busy}>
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
                <div
                  className="fb-comment"
                  key={c.id}
                  style={{ padding: "10px 0", borderTop: "1px solid var(--hairline)" }}
                >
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
        <button className="btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
