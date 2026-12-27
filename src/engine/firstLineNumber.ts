/**
 * abc2svg never numbers a tune's first line (`%%measurenb 0` starts at the second); AbcMusicStudio writes "1" there too. abc2svg writes a line's number as
 * `<g transform="translate(0,staffY)"><text class="…" x="staffX" y="dy">N</text></g>` in the system's SVG, so this
 * copies the second system's number onto the first, above the first staff, reading "1". Each tune of a drawing is
 * numbered on its own; a tune of one line has no number to copy and keeps none. The font goes in as an inline style
 * too, since the first system's stylesheet may not define the number's font class.
 */
const SVG = /<svg[\s\S]*?<\/svg>/g;
const TUNE_CLASS = /<svg[^>]*\bclass="[^"]*\btune(\d+)\b/;
const FIRST_STAFF = /<use x="([\d.-]+)" y="([\d.-]+)" xlink:href="#std/;
const LINE_NUMBER =
  /<g transform="translate\(0,[\d.-]+\)">\n<text class="([\w-]+(?: [\w-]+)*)" x="([\d.-]+)" y="([\d.-]+)">\d+<\/text>\n<\/g>/g;

const WHITE_SPACE = /\s+/;

/** What abc2svg wrote at the head of a system's first staff: its font class, x, and height above the staff. */
interface LineNumber {
  readonly dy: string;
  readonly fontClass: string;
  readonly x: string;
}

/**
 * `text` safe inside a double-quoted attribute. The font comes from a stylesheet a score's own `%%measurefont` can
 * write, and a score is shared and embedded: a `"` in it must not end the attribute.
 */
const escapeAttribute = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The line number abc2svg wrote at the head of this system's first staff, if any. */
function lineNumberOf(svg: string): LineNumber | null {
  const staff = svg.match(FIRST_STAFF);
  if (!staff) {
    return null;
  }
  for (const m of svg.matchAll(LINE_NUMBER)) {
    if (m[2] === staff[1]) {
      return { dy: m[3], fontClass: m[1], x: m[2] };
    }
  }
  return null;
}

/** The `font:` value of the first of `fontClass`'s classes a stylesheet of `markup` defines. */
function fontOf(markup: string, fontClass: string): string | null {
  for (const name of fontClass.split(WHITE_SPACE)) {
    const rule = `.${name}{font:`;
    const at = markup.indexOf(rule);
    const end = at < 0 ? -1 : markup.indexOf("}", at);
    if (end >= 0) {
      return markup.slice(at + rule.length, end);
    }
  }
  return null;
}

/** Per tune (its `tuneN` class): its first system, and the first line number a later system carries. */
function readTunes(markup: string): Map<string, { first: RegExpMatchArray; number: LineNumber | null }> {
  const tunes = new Map<string, { first: RegExpMatchArray; number: LineNumber | null }>();
  for (const m of markup.matchAll(SVG)) {
    const tune = m[0].match(TUNE_CLASS)?.[1];
    if (tune === undefined || !FIRST_STAFF.test(m[0])) {
      continue;
    }
    const known = tunes.get(tune);
    if (!known) {
      tunes.set(tune, { first: m, number: null });
    } else if (!known.number) {
      known.number = lineNumberOf(m[0]);
    }
  }
  return tunes;
}

/** Where the "1" goes in `first` and what it reads, or null when the tune has no number to copy. */
function firstLineEdit(
  markup: string,
  first: RegExpMatchArray,
  number: LineNumber | null,
): { at: number; text: string } | null {
  const svg = first[0];
  const staff = svg.match(FIRST_STAFF);
  // Inside abc2svg's scale group when the system has one, as the copied number was; else before `</svg>`.
  const close = svg.includes('<g class="g" transform="scale(') ? svg.lastIndexOf("</g>") : svg.lastIndexOf("</svg>");
  if (!(number && staff && close >= 0) || lineNumberOf(svg)) {
    return null;
  }
  const font = fontOf(markup, number.fontClass);
  const style = font ? ` style="font:${escapeAttribute(font)}"` : "";
  return {
    at: (first.index ?? 0) + close,
    text: `<g transform="translate(0,${staff[2]})">\n<text class="${number.fontClass}" x="${number.x}" y="${number.dy}"${style}>1</text>\n</g>\n`,
  };
}

export function numberFirstLines(markup: string): string {
  if (!markup.includes("<text class=")) {
    return markup;
  }
  const edits = [...readTunes(markup).values()]
    .map(({ first, number }) => firstLineEdit(markup, first, number))
    .filter((edit): edit is { at: number; text: string } => edit !== null)
    .sort((a, b) => b.at - a.at);
  let out = markup;
  for (const edit of edits) {
    out = out.slice(0, edit.at) + edit.text + out.slice(edit.at);
  }
  return out;
}
