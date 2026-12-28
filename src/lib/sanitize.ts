/**
 * Lightweight HTML sanitizer for editor Text blocks.
 * Preserves only safe inline/block formatting tags produced by our Helvetica text toolbar
 * (p, div, br, h1, h2, h3, strong, b, em, i, u, span, font) and safe inline styles
 * (font-size, color, text-align).
 */
export function sanitizeRichText(input: string): string {
  if (!input) return "";
  // Strip script/style/iframe/object blocks completely
  let out = input
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");

  // Allowlist tags
  const allowedTags = new Set([
    "p",
    "div",
    "br",
    "h1",
    "h2",
    "h3",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "span",
    "font",
  ]);

  out = out.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!allowedTags.has(tag)) return "";
    if (full.startsWith("</")) return `</${tag}>`;
    if (tag === "br") return "<br />";

    const keptAttrs: string[] = [];

    // Keep safe style properties only
    const styleMatch = /\bstyle\s*=\s*"([^"]*)"/i.exec(rawAttrs) || /\bstyle\s*=\s*'([^']*)'/i.exec(rawAttrs);
    if (styleMatch) {
      const safeDecls: string[] = [];
      for (const decl of styleMatch[1].split(";")) {
        const idx = decl.indexOf(":");
        if (idx < 0) continue;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        const val = decl.slice(idx + 1).trim();
        if (prop === "color" && /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))$/.test(val)) {
          safeDecls.push(`color:${val}`);
        } else if (prop === "font-size" && /^\d{1,3}(px|rem|em)$/.test(val)) {
          safeDecls.push(`font-size:${val}`);
        } else if (prop === "text-align" && /^(left|center|right)$/.test(val)) {
          safeDecls.push(`text-align:${val}`);
        } else if (prop === "font-weight" && /^(bold|bolder|normal|[1-9]00)$/.test(val)) {
          safeDecls.push(`font-weight:${val}`);
        } else if (prop === "font-style" && /^(italic|oblique|normal)$/.test(val)) {
          safeDecls.push(`font-style:${val}`);
        } else if (
          (prop === "text-decoration" || prop === "text-decoration-line") &&
          /^(underline|none)$/.test(val)
        ) {
          safeDecls.push(`${prop}:${val}`);
        }
      }
      if (safeDecls.length) keptAttrs.push(`style="${safeDecls.join(";")}"`);
    }

    // execCommand("foreColor") or ("fontSize") may emit <font color="..." size="...">
    if (tag === "font") {
      const colorM = /\bcolor\s*=\s*["']?(#[0-9a-fA-F]{3,8}|rgb\([^)]+\))["']?/i.exec(rawAttrs);
      if (colorM) keptAttrs.push(`color="${colorM[1]}"`);
    }

    return keptAttrs.length ? `<${tag} ${keptAttrs.join(" ")}>` : `<${tag}>`;
  });

  return out;
}
