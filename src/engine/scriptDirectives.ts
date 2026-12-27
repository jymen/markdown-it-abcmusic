/**
 * abc2svg runs code and raw markup a text carries (docs/SCORE-ENGINE.md, section 5.32, "Script directives"):
 * `%%beginjs … %%endjs` is `eval`ed (`js_inject`), `%%beginml` and `%%beginsvg` put their markup in the drawing as
 * written, and `%%loadjs <file>` loads a script by name. A score is shared, imported, compared and read on the
 * server, so none of that may reach abc2svg. Every text is passed through `withoutScriptDirectives` before abc2svg
 * reads it (the drawing, the model, the module loader): those directives and their blocks become comment lines of the
 * same length, so every offset still points at the text given, and a block never turns into a blank line that would
 * end the tune. Every check reads a line with its `\uXXXX` escapes decoded, as abc2svg acts on it. Also neutralised:
 * `%%beginps` (PostScript reaching the page), `%%select`, and `%%tune` or `%%voice` with more than plain words (a
 * regular expression from the text), any line naming `__proto__`, `constructor` or `prototype`, `%%ss-pref` and
 * `%%abcm2ps`, which change the directive prefix this scan follows, `%%show_source`,
 * whose argument abc2svg writes into the drawing as markup, and a font directive whose value could leave its `<style>`.
 */

/** abc2svg's directive line: an optional `%abc ` mark, then `%` and one prefix character, or `I:`; then the name. */
const DIRECTIVE = /^(?:%abc )?(%.|I:)\s*(\S+)/;
/**
 * The blocks abc2svg runs (`js`), draws as raw markup (`ml`, `svg`), or hands to its PostScript interpreter (`ps`):
 * `%%beginps` loads `psvg-1.js`, whose `.window` and `.call` operators reach any function of the page, so
 * `.window (eval) 1 .call` ran code (automated review of markdown-it-abcmusic, 2026-12-27).
 */
const CODE_BLOCKS = new Set(["js", "ml", "svg", "ps"]);
/**
 * Single-line directives that load a script, change the directive prefix, or (`show_source`) hand their argument to
 * the drawing as raw markup: abc2svg writes `%%show_source *<tag>` straight into the output, so a pasted
 * `<img onerror=…>` ran in the page (found by the /abc-check review, 2026-12-25).
 */
const CODE_LINES = new Set(["loadjs", "ss-pref", "abcm2ps", "show_source", "select"]);
/**
 * `%%tune` and `%%voice` take a regular expression from the text too (abc2svg's `tune_filter`, `voice_filter`), so a
 * crafted one could hang the page or the server; kept when the argument is plain words, which match only themselves
 * (automated review, 2026-12-27).
 */
const SELECTOR_LINES = new Set(["tune", "voice"]);
const LITERAL_SELECTOR = /^[\w .:-]*$/;
/**
 * abc2svg reads a directive line through `cnv_escape` before acting on it, so `%%\u006coadjs`, `%%map __proto\__`
 * (an unknown escape loses its backslash) or `%%map \u5f  _proto__` (`Number("0x5f  ")` is 95) read as plain text
 * here would get through: every check reads the line decoded the same way (automated review, 2026-12-27). A port of
 * `cnv_escape` (abc2svg 1.23.7, core/abc2svg.js), every non-ASCII result written as U+FFFD: only ASCII can spell a
 * name, and any table entry abc2svg has and this lacks leaves more ASCII here, never less.
 */
const ACCENTS = new Set(["`", "'", "^", "~", "=", "_", ".", '"', "o", "H", "v", "c", ";"]);
const OTHER = "\uFFFD";
const OCTAVE_ACCIDENTAL = /[1-5]/;
const LETTER = /[A-Za-z]/;
function decoded(src: string): string {
  if (!src.includes("\\")) {
    return src;
  }
  let out = "";
  let from = 0;
  for (;;) {
    const at = src.indexOf("\\", from);
    if (at < 0) {
      break;
    }
    out += src.slice(from, at);
    const i = at + 1;
    const c = src[i];
    if (c === undefined) {
      return `${out}\\`;
    }
    if ((c === "0" || c === "2") && src[i + 1] === "0" && OCTAVE_ACCIDENTAL.test(src[i + 2] ?? "")) {
      out += OTHER;
      from = i + 3;
      continue;
    }
    if (c === "u") {
      const code = Number(`0x${src.slice(i + 1, i + 5)}`);
      if (Number.isNaN(code) || code < 0x20) {
        out += `${src[i + 1] ?? ""}${OTHER}`;
        from = i + 2;
        continue;
      }
      if (code !== 0x5c) {
        out += String.fromCharCode(code);
        from = i + 5;
        continue;
      }
      // `\u005c`: abc2svg writes the backslash and moves past the four digits.
      out += "\\";
      from = i + 5;
      continue;
    }
    if (c === "t" || c === "n") {
      out += c === "t" ? "\t" : "\n";
      from = i + 1;
      continue;
    }
    const next = src[i + 1];
    if (next !== undefined && LETTER.test(next) && ACCENTS.has(c)) {
      out += `${next}${OTHER}`;
      from = i + 2;
      continue;
    }
    // Any other escape: abc2svg drops the backslash and keeps the character.
    out += c;
    from = i + 1;
  }
  return out + src.slice(from);
}
/**
 * The argument of `%%tune`, `%%voice` or `%%select` as abc2svg compiles it: raw, never decoded (`uncomment` with no
 * flag), cut at its first `%` that no backslash escapes, `\%` read as `%`.
 */
/** True when a `%%tune` or `%%voice` line, as written, selects by plain words; an escaped name never is. */
const selectorIsPlain = (raw: string): boolean => {
  const match = DIRECTIVE.exec(raw);
  return (
    match !== null &&
    SELECTOR_LINES.has(match[2]) &&
    LITERAL_SELECTOR.test(selectorArgument(raw.slice(match[0].length)))
  );
};
const SELECTOR_COMMENT = /([^\\])%.*/;
const ESCAPED_PERCENT = /\\%/g;
const selectorArgument = (raw: string): string =>
  raw.trimStart().startsWith("%") ? "" : raw.replace(SELECTOR_COMMENT, "$1").replace(ESCAPED_PERCENT, "%").trim();
/**
 * A line naming `__proto__`, `constructor` or `prototype`: abc2svg's `%%map` stores notes under the map's name in a
 * plain object, so `%%map __proto__ …` (or `I:map`, inline `[I:map …]`) wrote onto `Object.prototype`, which on the
 * server outlives the score (automated review, 2026-12-27). No ABC needs these words; such a line is neutralised whole.
 */
const PROTOTYPE_NAME = /__proto__|\bconstructor\b|\bprototype\b/;

/**
 * A font directive (`%%titlefont`, `%%setfont-1`, …): abc2svg writes its family and `class=` into the drawing's `<style>`
 * and attributes unescaped, so `%%titlefont x</style><img onerror=…>` put markup in the page (the /abc-check review,
 * 2026-12-25). No font name needs these characters; a line that has one is neutralised whole.
 */
const FONT_DIRECTIVE = /^(?:\w*font|setfont-\d)$/;
const UNSAFE_FONT_VALUE = /[<>{};&'`]/;
/**
 * A `class=` whose value is not a plain name: abc2svg copies it into a `class="…"` attribute unescaped, so
 * `class=a"onmouseover="…` added an event handler to the drawing (automated review, 2026-12-25). A `"` elsewhere in the
 * value stays allowed: abc2svg escapes it in the family name (firstLineNumber.test.ts).
 */
const UNSAFE_FONT_CLASS = /\bclass=(?![\w-]+(?:\s|$))/;
const unsafeFontValue = (value: string): boolean => UNSAFE_FONT_VALUE.test(value) || UNSAFE_FONT_CLASS.test(value);

/** `line` as a comment line of the same length: `%`, then spaces; a closing `\r` kept. */
const commented = (line: string): string => {
  if (line.length === 0) return line;
  const cr = line.endsWith("\r") ? "\r" : "";
  const body = line.length - cr.length;
  return body === 0 ? line : `%${" ".repeat(body - 1)}${cr}`;
};

/** True when `text` holds a directive `withoutScriptDirectives` neutralises. */
export const hasScriptDirectives = (text: string): boolean => withoutScriptDirectives(text) !== text;

/** `text` with every script directive and block made a comment, character for character. */
export function withoutScriptDirectives(text: string): string {
  if (
    !/(?:begin|loadjs|ss-pref|abcm2ps|show_source|select|tune|voice|font|__proto__|constructor|prototype|\\)/.test(text)
  ) {
    return text;
  }
  const lines = text.split("\n");
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = decoded(lines[i]);
    if (PROTOTYPE_NAME.test(line)) {
      lines[i] = commented(lines[i]);
      changed = true;
      continue;
    }
    const match = DIRECTIVE.exec(line);
    if (!match) continue;
    const [, prefix, name] = match;
    const argument = line.slice(match[0].length);
    if (
      CODE_LINES.has(name) ||
      (FONT_DIRECTIVE.test(name) && unsafeFontValue(argument)) ||
      (SELECTOR_LINES.has(name) && !selectorIsPlain(lines[i]))
    ) {
      lines[i] = commented(lines[i]);
      changed = true;
      continue;
    }
    if (!name.startsWith("begin") || !CODE_BLOCKS.has(name.slice(5))) continue;
    // abc2svg opens a block on the name as written; one spelled with escapes reaches it decoded as a single line.
    if (DIRECTIVE.exec(lines[i])?.[2] !== name) {
      lines[i] = commented(lines[i]);
      changed = true;
      continue;
    }
    // abc2svg ends the block at the first line opening with the same prefix and `end<type>`; with none, it reads
    // nothing more of the text.
    const end = `${prefix}end${name.slice(5)}`;
    let last = lines.findIndex((line, j) => j > i && line.startsWith(end));
    if (last < 0) last = lines.length - 1;
    for (let j = i; j <= last; j++) lines[j] = commented(lines[j]);
    changed = true;
    i = last;
  }
  return changed ? lines.join("\n") : text;
}
