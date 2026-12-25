# PROJECT SPEC — Self-Hosted Editorial Client Gallery

> **Status:** Ready to build in Google Antigravity  
> **Inspiration:** `oxidestudio.cc` (client-facing gallery) + Adobe Portfolio (row/block editor)  
> **Architecture:** Next.js (App Router, TypeScript) + Local Disk Storage (zero cloud DB / zero SQLite)

---

## 1. Before You Code — Open Confirmations to Ask the User
Verify these small points before finalizing the corresponding modules:
1. **Persistence confirmation (minor contradiction in original notes):** Note 5.1 mentioned "SQLite per gallery" while Note 5.4 explicitly chose **"not planning on sqlite3, rather than a local disk storage totally, as a home run thing."** This spec uses **100% local disk JSON + filesystem** (atomic writes, zero SQLite). Confirm that stays the final choice.
2. **Active vs. Expiring links:** Dashboard metrics noted "active/expiring links," while Note 5.2 said galleries should **not expire at all** (manual delete after job completion). This spec ships **Active** & **Password-Protected** link counts with **no auto-expiration**; confirm whether manual archive/disable toggle is helpful instead.
3. **Captions in `Manage Images`:** The Adobe Portfolio `Manage Images` reference includes an `"Add caption..."` input per photo, whereas the client lightbox requirement says **"no text"** (only like, select, and comment textbox). Should captions be omitted completely or stored for studio-internal reference only?
4. **Video upload limits & formats:** Confirm max video upload size and preferred playback default (**muted looping** vs **controls**).
5. **Client comments:** Should client comments (per-photo & gallery-level) support editing/deleting by the client, or submit-only append with optional author name? Should comments be tied to the live gallery only (not cleared on republish)? (Spec assumes append-only + optional name + preserved across republishes.)
6. **Undo / Redo in Editor:** Should the editor include `Undo` / `Redo` for draft edits (like the Adobe Portfolio reference sidebar), and where should `Update Live Site`, `Preview`, and `Back to Studio` sit in the full-width top bar?
7. **Text toolbar controls:** Confirm which controls stay in the floating dark charcoal toolbar (locked to Helvetica): Heading/Paragraph style, font size, line height, Bold, Italic, Underline, text color, alignment, link, clear formatting.
8. **Gallery download format:** Confirm original full-resolution files inside streamed ZIPs (keeping original filenames, deduplicating collisions) vs. optional web-size ZIP.
9. **Password change / login UX:** Confirm single env password (`STUDIO_PASSWORD`) for `/login` and optional per-gallery password (set/remove/clear per gallery in `/studio`).
10. **Mobile responsiveness:** Confirm how asymmetric multi-photo rows behave on narrow screens (e.g., keep 2-up/stacked cleanly with `8px` gutter, touch-visible like/select indicators).

---

## 2. Design System & Visual Tokens
- **Font family:** `Helvetica, "Helvetica Neue", Arial, sans-serif` — strictly everywhere (client view, login, studio, editor, inputs, numbers). Use `font-variant-numeric: tabular-nums` only if approved; default Helvetica numerals.
- **Background:** `#FFFFFF` (pure white everywhere, no dark mode, no outer page frame/borders).
- **Text primary:** `#111111` / `#000000`.
- **Text muted:** `#6B7280` / `#737373`.
- **Hairline dividers:** `#E5E5E5` / `#EBEBEB`.
- **Global layout max-width:** `1800px`, centered with minimal side padding (e.g., `padding-inline: clamp(12px, 2vw, 32px)` or clean white breathing room like `oxidestudio.cc`).
- **Global gutter:** **Exactly `8px`** between images inside a grid row, between stacked rows, and between vertical blocks.
- **Corner radius:** `0px` on all gallery images & videos.
- **Footers:** **None anywhere.**
- **Functional Accent Colors:**
  - Selected indicator: Standard flat green `#16A34A` circular dot with crisp white checkmark (`✓`), top-left corner of selected photo.
  - Liked heart: Crisp minimal heart in top-right corner; subtle pop scale animation on click; stays visible even when not hovering.
  - Hover vignette: Very subtle edge/top gradient (`rgba(0,0,0,0.22)` fading to transparent) so white heart/checkmark stay legible without obscuring the photo.
  - Editor blue: `#0067FF` (insertion line, centered `+` circle button, 4-panel popover, top-left row pill, primary modal buttons `Save New Order` / `Done`).
  - Editor publish green: `#16A34A` (`Update Live Site` pill button).
  - Editor destructive red: `#DC2626` (`Delete Row` / `Delete Grid` / `Delete Gallery`).
  - Editor text toolbar: Dark charcoal `#2B2B2B` floating bar directly above the active text block.
  - Lightbox backdrop: Translucent white `rgba(255, 255, 255, 0.92)` so the underlying gallery fades subtly behind portrait images.

---

## 3. Application Routes

| Route | Purpose | Auth |
| --- | --- | --- |
| `/` | Minimal redirect straight to `/studio` | Public (bounces to `/login` if unauth) |
| `/login` | Minimal pure-white Helvetica single-password login screen | Public |
| `/studio` | Full-width clean studio dashboard | Studio session required |
| `/studio/[slug]` | Adobe Portfolio-inspired row-based gallery editor (2-step draft -> live) | Studio session required |
| `/g/[slug]` | Client-facing editorial gallery (`oxidestudio.cc` aesthetic) | Optional gallery password gate |
| `/g/[slug]?preview=1` | Draft preview mode for the photographer | Studio session required |

---

## 4. Detailed Feature Specifications

### 4.1 Client Gallery (`/g/[slug]`)
1. **Password Gate (if gallery has a password):**
   - Pure white centered Helvetica prompt: Gallery title, password input, minimal `Enter` button. No footer.
2. **Non-Fixed Scrolling Header:**
   - Scrolls naturally out of view as the user scrolls down.
   - Styled cleanly in the airy uppercase/minimal spirit of `oxidestudio.cc`.
   - Contents:
     - Gallery title
     - Shoot date & total image/media count
     - **Liked** filter toggle (shows only liked photos, with count badge)
     - **Select** mode toggle
     - **Download** button (streams full-gallery ZIP of originals)
3. **Select Mode & Floating Bar:**
   - Clicking **Select** enables click-to-toggle selection across grid/image items.
   - Selected items display a **standard green circular dot with white tick** in the **top-left corner**.
   - While Select mode is active (or >=1 item selected), show a **padded floating bar centered at the top of the viewport** (`position: fixed; top: 20px; left: 50%; transform: translateX(-50%)`) with:
     - Selected count (`N selected`)
     - **Download Selected** (streams ZIP of selected originals)
     - **Clear / Done**
4. **Hover & Like Persistence:**
   - On image hover: very subtle vignette + heart icon in the **top-right corner** (opposite the top-left select badge).
   - Clicking heart triggers a small pop animation (`scale(1 -> 1.25 -> 1)`) and persists immediately via `POST /api/galleries/[slug]/interactions/like`.
   - Once liked, the heart **remains visible even when not hovering**.
   - Likes persist on the server in `interactions.json` so closing/reopening or viewing from another device shows the exact same likes.
5. **Justified Asymmetric Photo Grids (`oxidestudio.cc` look):**
   - Single `Image` block spans full container width (`max-width: 1800px`) preserving intrinsic aspect ratio.
   - `Photo Grid` block lays out photos into balanced justified rows where every image in a row shares the exact same rendered height, with widths proportional to each image's natural aspect ratio (`aspectRatio = width / height`), separated by exact **`8px`** gaps horizontally and **`8px`** vertically between rows.
   - Store `width` and `height` of every uploaded photo in `draft.json` / `live.json` on upload so layout never jumps or shifts on load.
   - Note: In the Liked filter view, reflow liked images cleanly into the same justified `8px` grid.
6. **Video Blocks:**
   - Rendered full container width with `0px` border radius.
   - Honors per-block playback setting chosen in the editor:
     - `muted-loop`: `<video autoPlay loop muted playsInline>` (subtle play/pause or completely clean editorial loop).
     - `controls`: minimal white/black overlay controls matching the Helvetica editorial aesthetic (play/pause, thin progress bar, mute toggle, fullscreen — not cluttered default chrome if styled cleanly).
7. **Text Blocks:**
   - Clean pure-white Helvetica typography block sitting between media rows with generous breathing room and exact `8px` vertical rhythm around neighbors.
8. **Translucent White Lightbox:**
   - Opens on photo click (when not in Select mode).
   - Translucent white backdrop (`rgba(255,255,255,0.92)`), crisp photo centered with generous clearance.
   - Top-right minimal `×` close button; subtle circular `<` and `>` navigation buttons on left/right edges.
   - Keyboard shortcuts: `ArrowLeft`, `ArrowRight`, `Escape`.
   - **No filename or caption text.**
   - Minimal action controls inside lightbox: **Like** toggle, **Select** toggle, and a subtle **Comment** toggle/panel opening a clean textbox so the client can leave a note on that specific photo (saved to `interactions.json` and visible in `/studio`).
9. **Bottom Gallery Feedback Box (NOT a footer):**
   - Placed below the final content row with clean whitespace.
   - Minimal Helvetica textarea (`"Leave general notes or request changes for this gallery..."`) + minimal `Send` button, plus optional confirmation state & previously sent feedback notes if desired.
   - Zero copyright lines, zero nav links, zero brand footer.

### 4.2 Studio Dashboard (`/studio`)
- **Full-width clean layout** (no left sidebar — pure white canvas, Helvetica, generous breathing room).
- **Top Bar:** Minimal wordmark / `STUDIO`, `+ New Gallery` button, `Log out` action.
- **Universal Summary Strip (no hard-coded cloud tier limit):**
  - **Storage Space Left:** Read live from `fs.statfs(DATA_DIR)` -> shows Used, Free, and Total (e.g. `14.2 GB used · 462 GB free of 476 GB`) with a razor-thin minimal progress bar. Respects `STORAGE_LIMIT_BYTES` env override if set.
  - **Total Galleries**
  - **Total Photos** (plus videos count if helpful)
  - **Active Links** (published galleries, noting how many are password-protected)
  - Optional Client Activity trigger/drawer summarizing unread/total likes & comments across galleries.
- **Vertically Stacked Gallery Heroes:**
  - Each gallery appears as a full-width editorial hero cover banner (sharp `0px` corners).
  - Clean horizontal whitespace strip **between** each gallery hero displaying:
    - Gallery title (left)
    - Item count · Shoot date · Storage used (e.g. `84 photos · Oct 2026 · 640 MB`)
    - Status indicator (`Published` / `Unpublished changes` / `Draft`)
    - Password control (quick inline toggle/modal to set, update, or remove password + copy link button)
    - Likes & comments count shortcut (opens Client Feedback modal showing liked filenames/thumbs, per-photo comments, and general gallery feedback notes)
    - Quick actions: `Edit`, `Open Live`, `Delete` (with confirmation)

### 4.3 Row-Based Gallery Editor (`/studio/[slug]`)
- **No sidebar clutter** — full-width canvas matching the client view's centered `1800px` max-width and `8px` gutters so editing feels 1:1 WYSIWYG.
- **Slim Top Editor Bar:**
  - Left: `← Studio`, editable gallery title, shoot date, draft status badge (`Draft changes` vs `Live`).
  - Right: `Undo` / `Redo` (if confirmed), `Preview` (opens `/g/[slug]?preview=1`), green **`Update Live Site`** pill button (copies `draft.json` -> `live.json` without touching `interactions.json`).
- **Blue Insertion Line & `+` Button (matches Adobe Portfolio ref):**
  - Hovering the horizontal seam between any two rows (or top/bottom of gallery) reveals a `2px` `#0067FF` line with a centered circular blue `+` button.
- **4-Panel Insertion Popup (strictly 4 panels):**
  - Royal blue (`#0067FF`) 2×2 grid popup with icons & labels:
    1. **Image** (single full-width image)
    2. **Photo Grid** (multi-image justified asymmetric row)
    3. **Video** (single uploaded video block)
    4. **Text** (inline Helvetica rich/styled text block)
- **Empty Upload Module (Image, Photo Grid, Video):**
  - White/ultra-light-grey clean placeholder block with top-left blue pill (`✎ Image ▾`, `✎ Photo grid ▾`, `✎ Video ▾`).
  - Centered prompt (e.g. `"Add Photos to create your grid:"`) and **ONLY ONE** circular button: upward arrow icon + **`Upload Files`**. **No Lightroom button.**
  - For **Photo Grid**, file picker accepts `multiple` images immediately and supports drag-and-drop onto the module.
- **Row Blue Pill Dropdown (top-left of every row):**
  - `Reorder Page Content` -> opens the `Reorder Content` modal.
  - `Manage Images` (shown on `Image` and `Photo Grid` rows) -> opens the full-screen `Manage Images` overlay.
  - Red `Delete Row` / `Delete Grid` -> removes the row from `draft.json` (orphan media cleanup happens on demand or safe delete when unreferenced in both `draft.json` and `live.json`).
  - **NO `Edit Grid Style` option** (gutter is locked to `8px` everywhere).
- **Video Row Controls:**
  - Once a video is uploaded, a compact mode selector inside the row pill/overlay toggles between **`Muted Loop`** and **`Player Controls`**.
- **Text Block Inline Editor:**
  - Empty dashed rectangle with faint `"Enter your text here..."` placeholder.
  - Focusing/selecting text pops the **floating dark charcoal toolbar** above the block with formatting controls (locked to **Helvetica** — no font-family dropdown needed).
- **`Reorder Content` Modal:**
  - Centered pure-white modal (`Reorder Content` heading).
  - Vertically draggable row items with `=` drag handle on the left, miniature stacked thumbnail preview of the row's assets, and label (`Image`, `Grid (3 Images)`, `Video`, `Text`).
  - Bottom actions: blue pill **`Save New Order`** and **`Cancel`**.
- **`Manage Images` Full-Screen Overlay:**
  - Top white bar: **`Manage Images`** on the left; `+ Add Photos`, `Cancel` (dark grey pill), and `Done` (blue pill) on the right.
  - Large cards laid out cleanly so you can **drag and drop to reorder** photos within the grid row and remove individual photos. (Caption input pending user confirmation #3.)

---

## 5. Local Disk Storage Architecture (`DATA_DIR`)

Default: `./data` (configurable via `DATA_DIR` env var for NAS/external drives/mini-PCs).

```text
data/
└── galleries/
    └── <slug>/
        ├── meta.json             # metadata + password hash + hero reference
        ├── draft.json            # array of ContentBlock objects (editor source of truth)
        ├── live.json             # published snapshot served to /g/[slug]
        ├── interactions.json     # client likes, per-photo comments, gallery feedback
        ├── originals/            # untouched uploads (<assetId>.<ext>)
        ├── previews/             # sharp web-optimized images (~2200px long edge, webp/jpg)
        ├── thumbs/               # sharp thumbnails (~360px long edge, webp) for Reorder UI
        └── videos/               # uploaded video files (<assetId>.mp4|.mov|.webm)
```

### Core TypeScript Data Shapes
```ts
type BlockType = "image" | "grid" | "video" | "text";

interface MediaAsset {
  id: string;
  originalName: string;
  storedFile: string;      // e.g. "<id>.jpg"
  mimeType: string;
  sizeBytes: number;
  width: number;           // intrinsic pixel dimensions (critical for justified grids)
  height: number;
  kind: "image" | "video";
  uploadedAt: string;
}

type ContentBlock =
  | { id: string; type: "image"; asset: MediaAsset | null }
  | { id: string; type: "grid"; assets: MediaAsset[] }
  | { id: string; type: "video"; asset: MediaAsset | null; mode: "muted-loop" | "controls" }
  | { id: string; type: "text"; html: string; align?: "left" | "center" | "right" };

interface GalleryMeta {
  slug: string;
  title: string;
  shootDate: string;       // ISO YYYY-MM-DD or display string
  passwordHash: string | null;
  heroAssetId: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
}

interface ClientComment {
  id: string;
  author?: string;
  text: string;
  createdAt: string;
}

interface GalleryInteractions {
  likes: Record<string, boolean>;              // key = asset.id
  photoComments: Record<string, ClientComment[]>;
  galleryComments: ClientComment[];
}
```

### Key Reliability & Security Rules
- **Atomic writes:** Serialize mutations per gallery with a tiny in-memory async mutex (`Map<slug, Promise<void>>`), write JSON to `${path}.tmp`, then `await fs.rename(tmp, path)`.
- **Separate files:** Publishing (`Update Live Site`) copies `draft.json -> live.json` and updates `meta.json`; it NEVER touches `interactions.json`.
- **Safe orphan cleanup:** Only delete a file in `originals/`, `previews/`, `thumbs/`, or `videos/` when its `asset.id` is no longer referenced in either `draft.json` OR `live.json` (or when the entire gallery is deleted).
- **HTTP Range streaming:** `/api/media/[slug]/[tier]/[filename]` must parse `Range: bytes=start-end` and respond `206 Partial Content` with `Accept-Ranges: bytes` so `<video>` seeking/scrubbing works smoothly in Safari and Chrome.
- **Path traversal guard:** Reject any `slug` not matching `/^[a-z0-9-]+$/`, and assert `resolvedPath.startsWith(path.resolve(DATA_DIR) + path.sep)` before reading or writing any file.
- **Universal disk meter:** Call `fs.statfs(DATA_DIR)` -> `total = blocks * bsize`, `free = bavail * bsize`. Sum gallery folder sizes on demand (or cache lightly) for per-gallery storage readouts.

---

## 6. API Routes Plan

- `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/session`
- `GET /api/studio/stats` (real disk free/total, total galleries, total photos/videos, active & password-protected link counts)
- `GET /api/studio/galleries` · `POST /api/studio/galleries`
- `GET /api/studio/galleries/[slug]` · `PATCH /api/studio/galleries/[slug]` (meta, password, hero) · `DELETE /api/studio/galleries/[slug]`
- `PUT /api/studio/galleries/[slug]/draft` (autosave or explicit save of `draft.json`)
- `POST /api/studio/galleries/[slug]/publish` (`draft.json` -> `live.json`)
- `POST /api/studio/galleries/[slug]/upload` (multipart upload -> `sharp` previews/thumbs or `videos/` stream-save)
- `GET /api/studio/galleries/[slug]/interactions` (view client likes & comments in `/studio`)
- `POST /api/g/[slug]/unlock` (verify gallery password & set scoped `HttpOnly` cookie)
- `GET /api/g/[slug]` (returns `live.json` + public meta + `interactions.json`; rejects if locked)
- `POST /api/g/[slug]/like` (toggle `assetId` like in `interactions.json`)
- `POST /api/g/[slug]/comment` (append per-photo or gallery-level comment)
- `GET /api/g/[slug]/download` (streams full gallery ZIP or `?ids=a,b,c` selected originals via `archiver`)
- `GET /api/media/[slug]/[tier]/[filename]` (`tier` in `originals|previews|thumbs|videos`, auth-checked, `Range`-aware)

---

## 7. Recommended Build Phases in Antigravity
1. **Phase 1 — Scaffold & Storage Engine:** Next.js App Router + TypeScript + Tailwind (or clean CSS modules), `lib/storage.ts` (atomic JSON + mutex + `fs.statfs` + safe paths), `lib/auth.ts` (scrypt + signed cookies), `.env.local`.
2. **Phase 2 — Studio Auth & Dashboard:** `/login`, `/` redirect, `/studio` full-width dashboard with real disk usage strip, stats, vertically stacked gallery heroes, metadata strip, password modal, create/delete gallery.
3. **Phase 3 — Media Pipeline:** Multipart upload endpoint, `sharp` preview + thumbnail generation with intrinsic `width`/`height`, safe `Range`-aware `/api/media/...` serving.
4. **Phase 4 — Row-Based Editor (`/studio/[slug]`):** Blue `+` insertion dividers, 4-panel popup, single `Upload Files` circle button, justified photo grid preview, inline text block with dark charcoal toolbar, video mode toggle, `Reorder Content` modal, `Manage Images` drag-and-drop overlay, draft autosave + green `Update Live Site`.
5. **Phase 5 — Client Gallery (`/g/[slug]`):** Password gate, scrolling header (`title`, `date`, `count`, `Liked`, `Select`, `Download`), justified `8px` rows, hover vignette + persistent heart animation, Select mode green top-left checkmarks + top-center floating bar, translucent white lightbox + per-photo comment box, bottom gallery feedback box, streaming ZIP downloads.
6. **Phase 6 — Polish & Studio Feedback Viewer:** Client likes/comments panel inside `/studio`, mobile responsiveness check, edge-case testing (large photos, `.mov`/`.mp4` video seeking, concurrent likes + republish safety, empty galleries).
