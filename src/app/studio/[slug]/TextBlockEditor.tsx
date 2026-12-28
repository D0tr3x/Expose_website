"use client";

import { useEffect, useRef, useState } from "react";
import { sanitizeRichText } from "@/lib/sanitize";
import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon } from "@/components/Icons";

const FONT_SIZES = [12, 14, 16, 18, 22, 28, 36, 48];

export default function TextBlockEditor({
  html,
  align = "left",
  onChange,
}: {
  html: string;
  align?: "left" | "center" | "right";
  onChange: (next: { html: string; align: "left" | "center" | "right" }) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const editableRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastHtml = useRef(html);

  const [focused, setFocused] = useState(false);
  const [blockTag, setBlockTag] = useState("p");
  const [fontSize, setFontSize] = useState("16");
  const [color, setColor] = useState("#111111");

  // Sync external updates (e.g. Undo/Redo) without resetting caret while typing
  useEffect(() => {
    const el = editableRef.current;
    if (!el) return;
    if (html !== lastHtml.current) {
      el.innerHTML = html;
      lastHtml.current = html;
    }
  }, [html]);

  useEffect(() => {
    if (editableRef.current) {
      editableRef.current.innerHTML = html;
      lastHtml.current = html;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track selection inside this editable so <select> and <input type="color"> can restore it
  useEffect(() => {
    function onSelChange() {
      const el = editableRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
    document.addEventListener("selectionchange", onSelChange);
    return () => document.removeEventListener("selectionchange", onSelChange);
  }, []);

  // Close toolbar when clicking completely outside this text block
  useEffect(() => {
    if (!focused) return;
    function onDocDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    }
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [focused]);

  function restoreSelection(selectAllIfCollapsed = false) {
    const el = editableRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;

    if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
      if (selectAllIfCollapsed && sel.isCollapsed && el.textContent?.trim()) {
        const all = document.createRange();
        all.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(all);
        savedRangeRef.current = all.cloneRange();
      }
      return;
    }

    // Fallback: select all text in the block so formatting still visibly applies
    const range = document.createRange();
    range.selectNodeContents(el);
    if (!selectAllIfCollapsed) range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    savedRangeRef.current = range.cloneRange();
  }

  function emit(nextAlign = align) {
    const el = editableRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const isEmpty = !el.textContent?.trim() && !raw.includes("<br");
    const clean = isEmpty ? "" : sanitizeRichText(raw);
    lastHtml.current = clean;
    onChange({ html: clean, align: nextAlign });
  }

  function exec(cmd: string, value?: string, selectAllIfCollapsed = false) {
    restoreSelection(selectAllIfCollapsed);
    // Use semantic tags (<b>, <i>, <u>) for B/I/U; CSS styles for color
    document.execCommand("styleWithCSS", false, cmd === "foreColor" ? "true" : "false");
    document.execCommand(cmd, false, value);
    emit();
  }

  function applyBlock(tag: string) {
    setBlockTag(tag);
    restoreSelection(false);
    document.execCommand("formatBlock", false, `<${tag}>`);
    emit();
  }

  function applyFontSize(px: string) {
    setFontSize(px);
    restoreSelection(true);
    const el = editableRef.current;
    if (!el) return;
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("fontSize", false, "7");
    el.querySelectorAll('font[size="7"]').forEach((node) => {
      const span = document.createElement("span");
      span.style.fontSize = `${px}px`;
      span.innerHTML = node.innerHTML;
      node.replaceWith(span);
    });
    emit();
  }

  function applyColor(hex: string) {
    setColor(hex);
    exec("foreColor", hex, true);
  }

  function applyAlign(next: "left" | "center" | "right") {
    emit(next);
  }

  function clearFormatting() {
    restoreSelection(true);
    document.execCommand("removeFormat", false);
    document.execCommand("formatBlock", false, "<p>");
    const el = editableRef.current;
    if (el) {
      el.querySelectorAll("span[style], font").forEach((node) => {
        const text = document.createTextNode(node.textContent || "");
        node.replaceWith(text);
      });
    }
    setBlockTag("p");
    setFontSize("16");
    setColor("#111111");
    emit("left");
  }

  const isEmpty = !html || html === "<br>" || html === "<br />";

  return (
    <div
      ref={wrapRef}
      className={`ed-text-wrap${focused ? " is-focused" : ""}${isEmpty ? " is-empty" : ""}`}
      onFocusCapture={() => setFocused(true)}
    >
      {focused && (
        <div
          className="ed-text-toolbar"
          role="toolbar"
          aria-label="Text formatting"
          onMouseDown={(e) => {
            const tag = (e.target as HTMLElement).tagName;
            if (tag !== "SELECT" && tag !== "OPTION" && tag !== "INPUT") {
              e.preventDefault();
            }
          }}
        >
          <select
            className="ed-tb-select"
            value={blockTag}
            onChange={(e) => applyBlock(e.target.value)}
            aria-label="Text style"
          >
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="p">Paragraph</option>
          </select>

          <select
            className="ed-tb-select ed-tb-size"
            value={fontSize}
            onChange={(e) => applyFontSize(e.target.value)}
            aria-label="Font size"
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={String(s)}>
                {s}px
              </option>
            ))}
          </select>

          <span className="ed-tb-sep" />

          <button type="button" className="ed-tb-btn" onClick={() => exec("bold", undefined, true)} title="Bold">
            <strong>B</strong>
          </button>
          <button type="button" className="ed-tb-btn" onClick={() => exec("italic", undefined, true)} title="Italic">
            <em>I</em>
          </button>
          <button type="button" className="ed-tb-btn" onClick={() => exec("underline", undefined, true)} title="Underline">
            <u>U</u>
          </button>

          <span className="ed-tb-sep" />

          <label className="ed-tb-color" title="Text color">
            <span>A</span>
            <span className="ed-tb-swatch" style={{ background: color }} />
            <input
              type="color"
              value={color}
              onChange={(e) => applyColor(e.target.value)}
              aria-label="Text color"
            />
          </label>

          <span className="ed-tb-sep" />

          <button
            type="button"
            className={`ed-tb-btn${align === "left" ? " is-active" : ""}`}
            onClick={() => applyAlign("left")}
            title="Align left"
          >
            <AlignLeftIcon size={14} />
          </button>
          <button
            type="button"
            className={`ed-tb-btn${align === "center" ? " is-active" : ""}`}
            onClick={() => applyAlign("center")}
            title="Align center"
          >
            <AlignCenterIcon size={14} />
          </button>
          <button
            type="button"
            className={`ed-tb-btn${align === "right" ? " is-active" : ""}`}
            onClick={() => applyAlign("right")}
            title="Align right"
          >
            <AlignRightIcon size={14} />
          </button>

          <span className="ed-tb-sep" />

          <button type="button" className="ed-tb-btn" onClick={clearFormatting} title="Clear formatting">
            Tₓ
          </button>
        </div>
      )}

      <div
        ref={editableRef}
        className="ed-text-editable"
        contentEditable
        suppressContentEditableWarning
        data-placeholder="Enter your text here..."
        style={{ textAlign: align }}
        onInput={() => emit()}
      />
    </div>
  );
}
