# Exposé — Self-Hosted Editorial Client Gallery

A self-hosted, home-run client photography gallery and visual block editor built with **Next.js (App Router, TypeScript)** and **100% local disk storage**—no cloud services, no SQLite, and no external database.

---

## Features

### Studio Dashboard (`/studio`)
- **Single-password studio login** (`/login`) using `HttpOnly; SameSite=Lax` HMAC-signed cookies and brute-force rate limiting.
- **Movable summary stat cards** (drag to reorder; saved automatically): real OS free/total disk space via `fs.statfs`, total galleries, photo/video counts, active & password-protected links, and client activity.
- **Full-width editorial gallery covers** with quick controls: set/remove per-gallery password, copy client link, view client likes & comments, manually disable/enable links (galleries never auto-expire), open live view, edit, or permanently delete.

### Visual Row-Based Editor (`/studio/[slug]`)
- **1:1 WYSIWYG canvas** (`1800px` max-width, exact `8px` gutters, `0px` sharp media corners, Helvetica typography, pure `#FFFFFF` background).
- **2-step draft → live publishing:** autosaves to `draft.json`; clicking **Update Live Site** copies `draft.json` → `live.json` without touching client likes or comments, and safely cleans up unreferenced media files.
- **4 content block types** via the blue `+` insertion line: **Image**, **Photo Grid** (aspect-ratio-justified rows), **Video** (muted looping autoplay or minimal controls), and **Text** (inline rich editor with floating charcoal formatting toolbar).
- **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), **S / M / L** client title size selector, **Preview** mode (`/g/[slug]?preview=1`), pointer-driven **Reorder Content** modal, and full-screen **Manage Images** overlay (drag-to-reorder, cover photo picker, and studio-only internal captions).

### Client Gallery (`/g/[slug]`)
- **Optional per-gallery password gate** and clean unavailable screen for unpublished or disabled links.
- **Justified asymmetric photo rows** with `8px` gutters, subtle hover vignette, persistent server-saved **Likes**, and **Liked** filter view.
- **Select mode** with flat green checkmark indicators and a floating top-center bar to **Download Selected** as a streamed full-resolution ZIP (preserving original filenames).
- **Translucent white lightbox** with adjacent image preloading, keyboard navigation (`←`, `→`, `Esc`), and an inline shadowed pill for **Like**, **Select**, and **per-photo comments**.
- **Gallery Notes** card at the bottom for general client feedback, visible inside `/studio`.

---

## Quick Start

### 1. Prerequisites
- **Node.js 20+** (tested on Node 24) and **npm**

### 2. Install & Configure
```bash
git clone https://github.com/D0tr3x/oxidestudio-gallery.git
cd oxidestudio-gallery
npm install
```

Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Edit `.env.local` and set your studio password and a 64-character random session secret:
```bash
# Generate a random SESSION_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

```env
STUDIO_PASSWORD=your-strong-password
SESSION_SECRET=your-64-char-random-hex
DATA_DIR=./data

# Optional: override OS disk size readout (in bytes)
# STORAGE_LIMIT_BYTES=107374182400

# Optional: upload size limits (defaults: 50 MB image, 1 GB video)
MAX_IMAGE_UPLOAD_BYTES=52428800
MAX_VIDEO_UPLOAD_BYTES=1073741824

# Set to 1 ONLY if running `npm start` over plain HTTP on a local home network (no HTTPS)
# INSECURE_COOKIES=1
```

### 3. Run
```bash
# Development
npm run dev

# Production (home server)
npm run build
npm start
```

Open `http://localhost:3000` (redirects to `/studio` → `/login`).

---

## Docker (Home Server)

Make sure `.env.local` exists (with `STUDIO_PASSWORD` and `SESSION_SECRET`), then build and start the container:

```bash
docker compose up -d --build
```

- Mounts `./data` (or any host drive/NAS path you edit in `docker-compose.yml`) to `/app/data`, so your galleries persist across rebuilds and the dashboard storage meter shows your real host drive capacity.
- If you access the container over plain `http://` on your home LAN (without an HTTPS reverse proxy like Caddy/Nginx/Cloudflare Tunnel), uncomment `INSECURE_COOKIES=1` in `.env.local` or `docker-compose.yml`.
- To update after pulling new changes:
  ```bash
  git pull
  docker compose up -d --build
  ```

---

## Local Disk Storage Layout (`DATA_DIR`)

All gallery data and media live in `DATA_DIR` (excluded from Git via `.gitignore`):

```text
data/
└── galleries/
    └── <slug>/
        ├── meta.json             # title, titleSize, shootDate, passwordHash, hero, publish state
        ├── draft.json            # editor blocks (autosaved)
        ├── live.json             # published snapshot served to /g/[slug]
        ├── interactions.json     # client likes, per-photo comments, gallery notes
        ├── originals/            # untouched full-resolution uploads for ZIP downloads
        ├── previews/             # sharp web-optimized WebP (~2200px)
        ├── thumbs/               # sharp thumbnails (~360px) for Reorder & Feedback UI
        └── videos/               # streamed video uploads (served with HTTP 206 Range support)
```

JSON writes are serialized per gallery and written atomically (`.tmp` + `rename`) so concurrent client likes/comments never corrupt state.

---

## Routes

| Route | Description | Access |
| --- | --- | --- |
| `/` | Redirects to `/studio` | Public |
| `/login` | Studio password login | Public |
| `/studio` | Studio dashboard & gallery overview | Studio auth |
| `/studio/[slug]` | Row-based gallery editor | Studio auth |
| `/g/[slug]` | Client-facing editorial gallery | Public or gallery password |
| `/g/[slug]?preview=1` | Unpublished draft preview | Studio auth |
