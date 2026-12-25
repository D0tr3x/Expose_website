# Confirmed Decisions (answers to PROJECT_SPEC.md Section 1)

Confirmed by the user on 2026-12-25. These override any open question in `PROJECT_SPEC.md`.

1. **Storage:** 100% local disk JSON + filesystem under `DATA_DIR`. No SQLite, no cloud.
2. **Links:** Galleries never auto-expire. Add a manual **Disable / Enable link** toggle per gallery in `/studio` (`meta.disabled: boolean`). Disabled galleries return a minimal "This gallery is not available" page to clients. Delete stays manual.
3. **Captions:** Kept in `Manage Images` (`Add caption...` input) for **studio-internal reference only**. Stored as `MediaAsset.caption?: string`. Never sent to or rendered in the client gallery (strip from public API responses).
4. **Video default:** New video blocks default to `mode: "muted-loop"`.
5. **Video upload limit:** 1 GB (`MAX_VIDEO_UPLOAD_BYTES=1073741824`).
6. **Client comments:** Append-only, optional author name, preserved across republishes (`interactions.json` never touched by publish).
7. **Undo / Redo:** Yes. Placed in the editor top bar on the right, next to `Preview` and `Update Live Site`.
8. **Text toolbar controls:** Heading/Paragraph, Font size, Bold / Italic / Underline, Text color, Alignment, Clear formatting. (**No** Link, **no** Line height.) Font locked to Helvetica.
9. **Downloads:** ZIPs contain full-resolution originals with original filenames (deduplicate collisions).
10. **Passwords:** Single `STUDIO_PASSWORD` from env for `/login`; optional per-gallery password set/changed/removed in `/studio`.
11. **Mobile:** Keep 2-up rows on tablets/phones, stack to 1 column on very narrow screens (< ~480px), 8px gap kept, like/select icons always visible on touch devices.
12. **Reference screenshots:** User will supply a folder of images for `docs/references/` before the client gallery / editor UI phases (3–5).
