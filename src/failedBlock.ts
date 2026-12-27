import { ABC_START_CONTEXT, type AbcTokenKind, readAbcTokens, WHITESPACE_SYMBOL } from "./abcTokens.js";
import type { AbcBlockMessage } from "./engine/warnings.js";
import { type AbcMusicLang, WORDS } from "./options.js";

/**
 * A block abc2svg could not draw: its ABC coloured as AbcMusicStudio's editor colours it (the token reader,
 * `abcTokens.ts`), each line numbered, the lines and columns abc2svg points at marked, and abc2svg's messages under
 * it. Every character of the ABC is escaped; the markup around it is the package's own.
 */

/** A token kind's class: `abc-tok-note`, `abc-tok-bar`… */
export const tokenClass = (kind: AbcTokenKind): string => `abc-tok-${kind}`;

/**
 * Each kind's look in AbcMusicStudio's editor, with its default theme (cerberus): the colour on a light page, the
 * colour on a dark one, and the weight or style the editor gives it. The colours are those its theme computes, each
 * read at 4.5:1 or more on the editor's background and its cursor line.
 */
const TOKEN_LOOK: Readonly<
  Record<AbcTokenKind, { light: string; dark: string; style?: "italic"; weight?: "600" | "700" }>
> = {
  accidental: { light: "#ba2019", dark: "#f47b74" },
  annotation: { light: "#ad005a", dark: "#ff7cca", style: "italic" },
  bar: { light: "#5e23a4", dark: "#b189df", weight: "600" },
  chord: { light: "#ad005a", dark: "#ff7cca", weight: "600" },
  comment: { light: "#555555", dark: "#a4a4a4", style: "italic" },
  decoration: { light: "#1b5249", dark: "#70eed3" },
  directive: { light: "#6a22b5", dark: "#b189df", style: "italic" },
  ending: { light: "#5e23a4", dark: "#b189df", weight: "700" },
  field: { light: "#0052b4", dark: "#57a1f9", weight: "600" },
  fieldValue: { light: "#454545", dark: "#a4a4a4" },
  grace: { light: "#0052b4", dark: "#57a1f9" },
  inlineField: { light: "#0052b4", dark: "#57a1f9", weight: "600" },
  length: { light: "#555555", dark: "#a4a4a4" },
  lyrics: { light: "#ad005a", dark: "#ff7cca", style: "italic" },
  note: { light: "#121212", dark: "#fcfcfc" },
  repeat: { light: "#4e1f90", dark: "#b189df", weight: "700" },
  rest: { light: "#555555", dark: "#a4a4a4", weight: "600" },
  slurTie: { light: "#555555", dark: "#a4a4a4" },
  text: { light: "#222222", dark: "#e1e1e1" },
  tuplet: { light: "#333333", dark: "#fad18a" },
};

/**
 * The failed block's stylesheet, also published as `abc-music.css`. Every selector is wrapped in `:where()`, so any
 * rule of the host's wins; each colour is a custom property (`--abc-tok-note`…) with the editor's colour as fallback,
 * light or dark by `light-dark()`, which follows the page's `color-scheme`. A browser without `light-dark()` keeps
 * the text colour.
 */
export const FAILED_BLOCK_CSS = [
  ":where(.abc-music__source){counter-reset:abc-music-line;overflow-x:auto}",
  ":where(.abc-music__line){counter-increment:abc-music-line}",
  ":where(.abc-music__line)::before{content:counter(abc-music-line);display:inline-block;min-width:3ch;margin-right:1.5ch;text-align:right;color:var(--abc-music-line-number,light-dark(#6b6b6b,#8a8a8a));user-select:none}",
  ":where(.abc-music__line--flagged){background:var(--abc-music-flagged,light-dark(#fce5bb,#4a3312))}",
  ":where(.abc-music__at){text-decoration:underline wavy var(--abc-music-at,light-dark(#cc2921,#f47b74));text-underline-offset:3px}",
  ":where(.abc-music__place){font-weight:600}",
  ...Object.entries(TOKEN_LOOK).map(
    ([kind, look]) =>
      `:where(.${tokenClass(kind as AbcTokenKind)}){color:var(--${tokenClass(kind as AbcTokenKind)},light-dark(${look.light},${look.dark}))${look.style ? `;font-style:${look.style}` : ""}${look.weight ? `;font-weight:${look.weight}` : ""}}`,
  ),
].join("\n");

/** Escapes text for HTML, as markdown-it's `escapeHtml` does. */
export const escapeHtml = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** `text` in `kind`'s class, or bare for white space; the characters at `marked` (offsets in `text`) underlined. */
function tokenHtml(text: string, kind: AbcTokenKind | null, marked: readonly number[]): string {
  const open = (extra: string) => {
    const classes = [kind ? tokenClass(kind) : "", extra].filter(Boolean).join(" ");
    return classes ? `<span class="${classes}">` : "";
  };
  const close = (extra: string) => (kind || extra ? "</span>" : "");
  let html = "";
  let from = 0;
  for (const at of marked) {
    if (at > from) {
      html += `${open("")}${escapeHtml(text.slice(from, at))}${close("")}`;
    }
    html += `${open("abc-music__at")}${escapeHtml(text.slice(at, at + 1))}${close("abc-music__at")}`;
    from = at + 1;
  }
  if (from < text.length) {
    html += `${open("")}${escapeHtml(text.slice(from))}${close("")}`;
  }
  return html;
}

/** One line coloured, the characters at `columns` (0-based) marked; a column past the line's end marks its end. */
function lineHtml(
  line: string,
  tokens: ReturnType<typeof readAbcTokens>["tokens"],
  columns: readonly number[],
): string {
  const inLine = [...new Set(columns.filter((c) => c < line.length))].sort((a, b) => a - b);
  let html = "";
  for (const token of tokens) {
    const marked = inLine.filter((c) => c >= token.from && c < token.to).map((c) => c - token.from);
    const kind = token.symbol === WHITESPACE_SYMBOL ? null : token.kind;
    html += tokenHtml(line.slice(token.from, token.to), kind, marked);
  }
  if (columns.some((c) => c >= line.length)) {
    html += '<span class="abc-music__at"> </span>';
  }
  return html;
}

/** The ABC coloured, one `abc-music__line` per line, the lines `messages` point at flagged. */
export function colouredAbcHtml(abc: string, messages: readonly AbcBlockMessage[] = []): string {
  const lines = abc.split("\n");
  // A last line end closes the last line; it opens no empty line.
  const shown = lines.length > 1 && lines.at(-1) === "" ? lines.slice(0, -1) : lines;
  let context = ABC_START_CONTEXT;
  return (
    shown
      .map((line, index) => {
        const read = readAbcTokens(line, context);
        context = read.next;
        const pointed = messages.filter((m) => m.line === index + 1);
        const columns = pointed.flatMap((m) => (m.column === null ? [] : [m.column - 1]));
        const flagged = pointed.length > 0 ? " abc-music__line--flagged" : "";
        return `<span class="abc-music__line${flagged}">${lineHtml(line, read.tokens, columns)}</span>`;
      })
      .join("\n") + (shown.length < lines.length ? "\n" : "")
  );
}

/** "Line 3, column 5", in the block's language; nothing for a message with no place. */
function placeText(message: AbcBlockMessage, lang: AbcMusicLang): string {
  const words = WORDS[lang];
  if (message.line === null) {
    return "";
  }
  return message.column === null
    ? `${words.line} ${message.line}`
    : `${words.line} ${message.line}, ${words.column} ${message.column}`;
}

/**
 * The failed block: a heading, the ABC coloured in a `<pre>`, then abc2svg's messages, each with its line and column
 * in the block's own ABC. The stylesheet comes first, inside the block.
 */
export function failedBlockHtml(abc: string, messages: readonly AbcBlockMessage[], lang: AbcMusicLang): string {
  const words = WORDS[lang];
  const items = messages
    .map((m) => {
      const place = placeText(m, lang);
      const placeHtml = place ? `<span class="abc-music__place">${escapeHtml(place)}</span> ` : "";
      return `<li class="abc-music__message">${placeHtml}${escapeHtml(m.message)}</li>`;
    })
    .join("");
  const list = items
    ? `<p class="abc-music__messages-label">${escapeHtml(words.messages)}</p><ul class="abc-music__messages">${items}</ul>`
    : "";
  return (
    `<div class="abc-music abc-music--error"><style>${FAILED_BLOCK_CSS}</style>` +
    `<p class="abc-music__heading">${escapeHtml(words.failedHeading)}</p>` +
    `<pre class="abc-music__source">${colouredAbcHtml(abc, messages)}</pre>${list}</div>\n`
  );
}
