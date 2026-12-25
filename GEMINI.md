# Project Rules — Self-Hosted Editorial Client Gallery

You are building a self-hosted, home-run photography client gallery and studio editor web app inspired by `oxidestudio.cc` (client view) and Adobe Portfolio (block editor).

> **Confirmed decisions live in `DECISIONS.md`** — they resolve every item in `PROJECT_SPEC.md` Section 1 and take precedence over it.

## Non-Negotiable Principles
1. **Do NOT assume unconfirmed details.** If a requirement is ambiguous or listed in `PROJECT_SPEC.md` under "Open Confirmations", stop and ask the user before implementing that piece.
2. **Aesthetic & Typography (Strict):**
   - **Font:** Strictly `Helvetica, "Helvetica Neue", Arial, sans-serif` everywhere (client gallery, login, studio dashboard, editor, numbers, buttons). Do not introduce secondary fonts unless explicitly approved.
   - **Background:** Pure white (`#FFFFFF`) everywhere. No grey outer page framing, no dark mode.
   - **Gutter:** Exactly `8px` everywhere between images inside photo grids, between rows, and around media edges inside the container. Do not add a gutter/grid-style setting.
   - **Corners:** Sharp square corners (`border-radius: 0`) on gallery photos and videos. UI controls (pills, modals, floating select bar) may use subtle rounded corners matching the reference screenshots.
   - **Container:** Centered `max-width: 1800px` for editorial balance.
   - **Footers:** **Zero footers anywhere** (not on client gallery, login, studio, or editor).
   - **Color accents:** Keep client view monochrome except the standard flat green selected dot+tick (`#16A34A` / standard green) and active heart highlight. Keep Adobe Portfolio-inspired functional colors inside the editor (`#0067FF` blue for `+` dividers, 4-panel popup, row pills, primary modal buttons; red for Delete actions; green for `Update Live Site` and selected ticks; dark charcoal floating bar for active text formatting).
3. **Storage & Stack:**
   - **Next.js (App Router, TypeScript)** + **Pure local filesystem storage** under `DATA_DIR` (default `./data`).
   - **No SQLite, no Postgres, no S3/R2, no external cloud services** unless the user explicitly asks to add them later.
   - Separate per-gallery JSON files so publishing never overwrites client interactions:
     - `meta.json` (id, slug, title, shootDate, passwordHash, heroAssetId, createdAt, updatedAt, publishedAt)
     - `draft.json` (editable rows/blocks)
     - `live.json` (snapshot copied from `draft.json` only on **Update Live Site**)
     - `interactions.json` (`likes: Record<assetId, boolean>`, `photoComments: Record<assetId, Comment[]>`, `galleryComments: Comment[]`)
   - **Atomic JSON writes:** Always write to `<file>.tmp` and `fs.rename()` into place so concurrent likes/comments never corrupt JSON files.
   - **Disk usage readout:** Use Node's built-in `fs.statfs(DATA_DIR)` to dynamically show real free/total disk space regardless of OS or hardware (optional `STORAGE_LIMIT_BYTES` env override).
   - **Original vs preview:** Generate optimized previews (`sharp`) for fast gallery rendering and tiny thumbnails for the Reorder modal, while keeping untouched originals in `originals/` for downloads.
   - **Video streaming:** Media API routes MUST support HTTP `Range` (`206 Partial Content`) requests for `.mp4`/`.mov`/`.webm` seeking and smooth looping.
   - **Security:** Hash passwords with Node `crypto.scrypt` (or `bcryptjs`), use `HttpOnly; SameSite=Lax` HMAC-signed cookies, and validate every `slug` and filename against path traversal (`path.resolve` prefix check against `DATA_DIR`).
4. **Key Reference Rules (See `PROJECT_SPEC.md` & `docs/references/`):**
   - **Client Header:** Non-fixed (scrolls with page). Contains gallery title, shoot date, image count, **Liked** filter toggle, **Select** mode toggle, and **Download** (all images ZIP).
   - **Select Mode:** Green dot with checkmark in top-left of selected items; padded floating bar centered at top of viewport with **Download Selected (ZIP)** and **Clear / Done**.
   - **Hover & Like:** Very subtle vignette on hover, heart icon in opposite corner (top-right). Subtle pop animation on click; heart stays visible once liked even when not hovering. Likes persist on disk across browsers/sessions.
   - **Lightbox:** Translucent white overlay (faded gallery visible behind portrait images), minimal `×` close (top-right) and chevron arrows, keyboard nav (`ArrowLeft`, `ArrowRight`, `Escape`). Supports **like**, **select**, and a **per-photo comment textbox** visible to the photographer in `/studio`. **No captions/filenames shown on client photos.**
   - **Gallery Feedback Box:** Clean minimal feedback textarea at the bottom of the client gallery (NOT a footer—no copyright/links) so clients can leave general notes/revision requests visible in `/studio`.
   - **Editor (`+` Popup):** Strictly **4 panels only**: `Image`, `Photo Grid`, `Video`, `Text`. Clicking Image, Photo Grid, or Video opens the empty white placeholder module with **only** the circular `Upload Files` button (NO Lightroom button).
   - **Row Pill Menu:** Top-left blue pill on every row opens: `Reorder Page Content`, `Manage Images` (for Image/Photo Grid), and red `Delete Row`/`Delete Grid`. **No `Edit Grid Style`.**
   - **Text Block:** Dashed outline when empty (`Enter your text here...`), floating dark charcoal formatting toolbar when active (locked to Helvetica).
   - **Video Block:** Supports direct file upload with per-block toggle between **muted looping autoplay** and **minimal player controls** matching the site UI.
   - **Photo Grids:** Justified asymmetric rows matching `oxidestudio.cc` (images in a row share the same height scaled by aspect ratio to span the full container width with `8px` gaps).
   - **Root `/`:** Minimal redirect to `/studio` (which redirects to `/login` when unauthenticated).
   - **Galleries do not auto-expire** by default; photographer removes completed jobs manually.
