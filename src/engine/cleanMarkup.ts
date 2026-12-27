/**
 * abc2svg's drawing is markup built from the score's own text, and several directives reach it unescaped: a font
 * written with `\u003c`, an inline `[I:setfont-1 …]`, a `Q:"…"` tempo text, `%%bgcolor` (measured 2026-12-25, each
 * put an `<img onerror>` in the drawing after `withoutScriptDirectives`). Filtering directives one by one cannot close
 * that class, so every drawing is cleaned before it reaches a page: the browser's (`render.ts`) and the server's
 * `:::abc` blocks (`markdownAbc.ts`).
 *
 * - Elements: only the ones abc2svg and its modules write (`DRAWN_ELEMENTS`). No script, event handler, HTML element,
 *   form, link, `<image>` or `<feImage>` survives. Any `href` that does not point inside the drawing (`#…`), and any
 *   attribute holding an outside `url(…)`, is taken out; a `<use>` left with no address goes too.
 * - CSS: a `<style>` applies to the whole page, so comments are removed and only the rule shapes abc2svg writes are
 *   kept: class and SVG-tag selectors with font, text, paint and outline properties, and the `@font-face` of
 *   abc2svg's `music` font from a `data:` address, nothing else. A selector on abc2svg's own classes stays as written;
 *   any other is scoped to SVG (`svg .x`, `svg.x`), so a tune's rule never reaches the page's own elements. `@import`,
 *   nested rules, and every `url()` or image function not pointing inside the drawing are dropped, in `<style>` and in
 *   attributes alike. The sheet is read in single passes, so a crafted one cannot make it slow.
 */

interface CleanConfig {
  ALLOWED_TAGS: string[];
  RETURN_DOM_FRAGMENT: true;
}

/** The part of DOMPurify used here, so the browser's instance and the server's (on jsdom) both fit. */
export interface MarkupPurifier {
  /** DOMPurify 3.5's types allow null for a fragment; it is never null for a string input. */
  sanitize: (markup: string, config: CleanConfig) => DocumentFragment | null;
}

/** What abc2svg (svg, defs, g, path, rect, text, tspan, use, style, title, marker), the tablature module's filter and basic shapes draw with. */
const DRAWN_ELEMENTS = [
  "circle",
  "defs",
  "ellipse",
  "feComposite",
  "feFlood",
  "filter",
  "g",
  "line",
  "marker",
  "path",
  "polygon",
  "polyline",
  "rect",
  "style",
  "svg",
  "text",
  "title",
  "tspan",
  "use",
];

const CONFIG: CleanConfig = {
  ALLOWED_TAGS: DRAWN_ELEMENTS,
  RETURN_DOM_FRAGMENT: true,
};

/** The SVG elements a selector may name: abc2svg writes `.f2-d1 text,tspan` and `text.mid`. */
const SVG_TAG = "(?:svg|g|text|tspan|path|rect|use|ellipse|circle|line|polyline|polygon)";
/** One compound selector: an SVG tag, a class, or both (`.f0-d1`, `.bn`, `text.mid`, `tspan`). */
const COMPOUND = `(?:${SVG_TAG}(?:\\.[\\w-]+)?|\\.[\\w-]+)`;
/** One selector: compound selectors joined by descendant spaces. */
const SELECTOR = new RegExp(`^${COMPOUND}(?:\\s+${COMPOUND})*$`, "i");
/** Font, text and paint properties: everything abc2svg's rules set (fonts, decorations, chord and grid modules). */
const PROPERTY =
  /^(?:font(?:-[a-z]+)?|text-(?:anchor|decoration)|baseline-shift|dominant-baseline|letter-spacing|word-spacing|fill(?:-opacity)?|stroke(?:-[a-z]+)?|color|filter|white-space|outline(?:-[a-z]+)?)$/;
/**
 * A `url(…)` that is not `url(#…)`: an address outside the drawing. An attribute holding a backslash is removed as
 * well, since a CSS escape (`u\\72l(…)`) spells `url(` without matching this; abc2svg writes none in an attribute.
 */
const OUTSIDE_URL = /url\(\s*(?!['"]?#)/i;
/** The CSS functions besides `url()` that load an image: `image-set()`, `image()`, `cross-fade()`, `src()`, `element()`. */
const IMAGE_FUNCTION = /(?:image-set|image|cross-fade|src|element)\s*\(/i;
/**
 * The source of the music font abc2svg embeds: a `data:` address with balanced quotes and an optional `format()`.
 * Written so no two parts can match the same characters (no quadratic backtracking on a crafted sheet).
 */
const MUSIC_FONT_SOURCE =
  /^src\s*:\s*url\(\s*(["']?)data:[\w.+/-]+(?:;[\w=-]+)*,[A-Za-z0-9+/=]*\1\s*\)(?:\s*format\(\s*(["']?)[\w-]+\2\s*\))?$/i;
/** The only family a drawing may declare: abc2svg's embedded music font, which the page itself never uses. */
const MUSIC_FONT_FAMILY = /^font-family\s*:\s*(["']?)music\1$/i;
/** A backslash escape, an at-rule, markup, a comment mark or an old IE `expression()`: nothing abc2svg writes in a value. */
const UNSAFE_VALUE = /[\\@<>]|\/\*|\*\/|expression\(/i;
const FONT_FACE = /^@font-face$/i;
/** A sheet longer than this is not abc2svg's (its music font is about 30 KB): dropped before any rule is read. */
const LONGEST_SHEET = 512 * 1024;

/** One `property: value` declaration, kept only when it is a known property with no outside address. */
const keptDeclaration = (declaration: string): boolean => {
  const colon = declaration.indexOf(":");
  if (colon < 0) {
    return false;
  }
  const property = declaration.slice(0, colon).trim().toLowerCase();
  const value = declaration.slice(colon + 1);
  return (
    PROPERTY.test(property) && !OUTSIDE_URL.test(value) && !IMAGE_FUNCTION.test(value) && !UNSAFE_VALUE.test(value)
  );
};

/** A declaration list with only the declarations `keptDeclaration` allows. */
const cleanDeclarations = (body: string): string =>
  body
    .split(";")
    .filter((d) => d.trim() !== "" && keptDeclaration(d))
    .map((d) => d.trim())
    .join(";");

/** `body` split at each `;` outside parentheses, in one pass (a `data:` address holds a `;`). */
function declarationsOf(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c === "(") {
      depth += 1;
    } else if (c === ")") {
      depth = Math.max(0, depth - 1);
    } else if (c === ";" && depth === 0) {
      parts.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(body.slice(start).trim());
  return parts.filter((part) => part !== "");
}

/** An `@font-face` body kept whole only when it is abc2svg's music font: family `music`, file from a `data:` address. */
const cleanFontFace = (body: string): string | null => {
  const parts = declarationsOf(body);
  const family = parts.filter((d) => MUSIC_FONT_FAMILY.test(d));
  const source = parts.filter((d) => MUSIC_FONT_SOURCE.test(d));
  return family.length === 1 && source.length === 1 && parts.length === 2 ? `${family[0]};${source[0]}` : null;
};

/** `css` without its comments, in one pass; null when a comment is left open. */
function withoutComments(css: string): string | null {
  let out = "";
  let from = 0;
  for (let open = css.indexOf("/*"); open >= 0; open = css.indexOf("/*", from)) {
    const close = css.indexOf("*/", open + 2);
    if (close < 0) {
      return null;
    }
    out += css.slice(from, open);
    from = close + 2;
  }
  out += css.slice(from);
  return out.includes("*/") ? null : out;
}

/** The `prelude { body }` rules of `css` with no block inside them, in one pass; a nested rule (`@media`) is skipped. */
function rulesOf(css: string): Array<{ prelude: string; body: string }> {
  const rules: Array<{ prelude: string; body: string }> = [];
  let from = 0;
  for (let open = css.indexOf("{"); open >= 0; open = css.indexOf("{", from)) {
    const close = css.indexOf("}", open + 1);
    if (close < 0) {
      break;
    }
    const body = css.slice(open + 1, close);
    if (!body.includes("{")) {
      rules.push({ body, prelude: css.slice(from, open).trim() });
    }
    from = close + 1;
  }
  return rules;
}

/**
 * The classes abc2svg and its modules give their own rules (read from the vendored sources): font classes (`f0-d1`),
 * staff and bar strokes, the box, the chord and grid modules. A rule on these stays as written: a staff line drawn
 * through `<use>` is a copy in a shadow tree that `svg .slW` would never match, so scoping them loses the staff.
 */
const ABC2SVG_CLASS = /^(?:f\d+(?:-[\w]+)?|bg\d*|jc\d|bW|bn|box|bthW|fj|fng|frn|mid|sW|slW|sldW|slthW|sltnW|stroke)$/;
const CLASS_NAME = /\.([\w-]+)/g;

/** True when every class `selector` names is one of abc2svg's, and it names at least one. */
const onAbc2svgClasses = (selector: string): boolean => {
  const classes = [...selector.matchAll(CLASS_NAME)].map((m) => m[1]);
  return classes.length > 0 && classes.every((name) => ABC2SVG_CLASS.test(name));
};

/**
 * `prelude` as a selector list that cannot reach the page's own elements: a selector on abc2svg's classes stays as
 * written; any other is scoped to SVG (`svg .x, svg.x`, `svg tspan`), so a tune's `.flex` or `.btn` rule never
 * leaves the drawing. Null when any selector in it is not a shape abc2svg writes.
 */
const scopedSelector = (prelude: string): string | null => {
  const selectors = prelude.split(",").map((selector) => selector.trim());
  if (!selectors.every((selector) => SELECTOR.test(selector))) {
    return null;
  }
  return selectors
    .flatMap((selector) => {
      if (onAbc2svgClasses(selector)) {
        return [selector];
      }
      return selector.startsWith(".") ? [`svg ${selector}`, `svg${selector}`] : [`svg ${selector}`];
    })
    .join(",");
};

/** `css` with only the rule shapes abc2svg writes; everything else, text between rules included, is dropped. */
export function cleanDrawingCss(css: string): string {
  const plain = css.length > LONGEST_SHEET ? null : withoutComments(css);
  if (plain === null) {
    return "";
  }
  const kept: string[] = [];
  for (const { prelude, body } of rulesOf(plain)) {
    if (FONT_FACE.test(prelude)) {
      const face = cleanFontFace(body);
      if (face) {
        kept.push(`@font-face{${face}}`);
      }
    } else {
      const scoped = scopedSelector(prelude);
      const declarations = scoped ? cleanDeclarations(body) : "";
      if (scoped && declarations) {
        kept.push(`${scoped}{${declarations}}`);
      }
    }
  }
  return kept.length > 0 ? `\n${kept.join("\n")}\n` : "";
}

/** `markup` without anything that runs code, loads an outside address, or styles the page beyond the drawing. */
export function cleanDrawingMarkup(purifier: MarkupPurifier, markup: string): string {
  const fragment = purifier.sanitize(markup, CONFIG);
  if (!fragment) {
    return "";
  }
  for (const element of fragment.querySelectorAll("*")) {
    for (const attribute of [...element.attributes]) {
      const isAddress = attribute.localName === "href";
      if (
        (isAddress && !attribute.value.trim().startsWith("#")) ||
        OUTSIDE_URL.test(attribute.value) ||
        IMAGE_FUNCTION.test(attribute.value) ||
        attribute.value.includes("\\")
      ) {
        element.removeAttributeNode(attribute);
      }
    }
  }
  for (const use of fragment.querySelectorAll("use")) {
    if (![...use.attributes].some((a) => a.localName === "href")) {
      use.remove();
    }
  }
  for (const style of fragment.querySelectorAll("style")) {
    style.textContent = cleanDrawingCss(style.textContent ?? "");
  }
  for (const styled of fragment.querySelectorAll("[style]")) {
    const declarations = cleanDeclarations(styled.getAttribute("style") ?? "");
    if (declarations) {
      styled.setAttribute("style", declarations);
    } else {
      styled.removeAttribute("style");
    }
  }
  const holder = fragment.ownerDocument.createElement("div");
  holder.append(fragment);
  return holder.innerHTML;
}
