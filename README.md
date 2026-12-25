# Antigravity Handoff Kit — Self-Hosted Editorial Client Gallery

## How to Start in Google Antigravity
1. Unzip this folder into your new project directory (e.g., `gallery-studio/`).
2. Save your reference screenshots from the chat into `docs/references/` (see `docs/references/CHECKLIST.md`).
3. (Optional) Download the interactive `index.html` preview from the earlier chat turn and save it as `docs/references/preview-reference.html` so Antigravity can match the exact look and layout.
4. Copy `.env.example` to `.env.local` and set your `STUDIO_PASSWORD` and `SESSION_SECRET`.
5. Open the folder in **Google Antigravity** (App or IDE). Antigravity automatically loads `GEMINI.md` from the workspace root as always-on project rules.
6. Paste the prompt from `ANTIGRAVITY_PROMPT.md` into your first chat and answer its quick confirmation questions.

## What's Inside
- `GEMINI.md` — Always-active Antigravity workspace rules (under 24 KB, plain Markdown, no frontmatter).
- `PROJECT_SPEC.md` — Full architecture, visual tokens, routes, data schemas, API contract, open confirmations, and build phases.
- `ANTIGRAVITY_PROMPT.md` — Ready-to-paste first prompt to kick off development cleanly.
- `.env.example` — Environment variable template for local / home-server deployment.
- `.gitignore.recommended` — Ensures `data/`, `.env.local`, and `node_modules/` never get committed.
- `docs/references/CHECKLIST.md` — Checklist of the 14 screenshots to drop into `docs/references/`.
