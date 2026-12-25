# Ready-to-Paste Antigravity Kickoff Prompt

Copy and paste the block below as your first message in Antigravity (after opening the folder containing `GEMINI.md`, `PROJECT_SPEC.md`, and your reference screenshots in `docs/references/`):

---

I want to build a self-hosted, home-run client photography gallery and studio editor web app.

Please read @GEMINI.md and @PROJECT_SPEC.md first, and inspect all reference screenshots in `docs/references/` (plus `docs/references/preview-reference.html` if present).

Before writing code, please confirm the short list in Section 1 ("Open Confirmations to Ask the User") of `PROJECT_SPEC.md` with me—especially:
1. Confirming 100% local disk JSON + filesystem storage (no SQLite, no cloud).
2. Confirming no auto-expiring links (manual delete/archive instead).
3. Confirming captions in `Manage Images` (none vs studio-only).
4. Confirming video upload limits/default playback mode, Undo/Redo in editor, and client comment behavior.

Once I confirm those points, start with **Phase 1 (Scaffold & Storage Engine)** and **Phase 2 (Studio Auth & Dashboard)**, verify the app builds cleanly with `npm run build`, and check in before moving to Phases 3–6. Do not assume any unconfirmed styling or features—ask first.
