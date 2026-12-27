/**
 * abc2svg's messages as a reader is shown them (AbcMusicStudio's `src/utils/scoreEngine/abc2svg/warnings.ts`, cut to
 * what a markdown block needs): the place abc2svg writes in front of a message taken off, the place kept 1-based, and
 * an unknown decoration, which abc2svg reports with no place, placed on the `!` that opens it.
 */

/** One message, its place 1-based, or null where abc2svg gave none (or it falls on a line the block does not have). */
export interface AbcBlockMessage {
  readonly message: string;
  readonly line: number | null;
  readonly column: number | null;
}

/** abc2svg prefixes each message with the file name, line, column and severity ("abc2svg:12:4 Error: "). */
const MESSAGE_PLACE = /^[^:\n]*:\d+:\d+\s+(?:(?:Error|Warning):\s*)?/;
/** The severity abc2svg writes in front of a message it places nowhere. */
const UNPLACED_SEVERITY = /^(?:Error|Warning):\s*/;
/** abc2svg's report of a decoration it does not know (`deco_def`), the name as written between the `!`s. */
const UNKNOWN_DECORATION = /^Unknown decoration '([\s\S]*)'$/;
/** A line that holds no music: a field (`T:`, `w:`, …) or a comment. */
const NOT_MUSIC_LINE = /^(?:[A-Za-z+]:|%)/;

/** One message abc2svg handed to `errmsg`, with its 0-based place (NaN, or null, where there is none). */
export function abc2svgWarning(message: string, line: number | null, column: number | null): AbcBlockMessage {
  const placed = line !== null && column !== null && Number.isFinite(line) && Number.isFinite(column);
  const text = message.replace(MESSAGE_PLACE, "").replace(UNPLACED_SEVERITY, "");
  return {
    message: text,
    line: placed ? line + 1 : null,
    // At the end of the text abc2svg can count one before the line's start.
    column: placed && column >= 0 ? column + 1 : null,
  };
}

/** An annotation or chord symbol, closed or not. */
const QUOTED = /"[^"]*"?/g;
/** A comment to the end of the line. */
const COMMENT = /%.*$/;
/** A decoration: the next `!` closes it. */
const DECORATION = /!([^!]*)!/g;

/** A music line with its annotations, chord symbols and comment blanked out, so no `!` in them is read. */
const musicOnly = (line: string): string =>
  line.replace(QUOTED, (quoted) => " ".repeat(quoted.length)).replace(COMMENT, (comment) => " ".repeat(comment.length));

/** Each `!name!` of `text`, in reading order, with its 1-based line and column, paired as abc2svg's `get_deco` does. */
function decorationsOf(text: string): { name: string; line: number; column: number }[] {
  const found: { name: string; line: number; column: number }[] = [];
  for (const [index, line] of text.split("\n").entries()) {
    if (NOT_MUSIC_LINE.test(line)) {
      continue;
    }
    for (const m of musicOnly(line).matchAll(DECORATION)) {
      found.push({ name: line.slice(m.index + 1, m.index + 1 + m[1].length), line: index + 1, column: m.index + 1 });
    }
  }
  return found;
}

/**
 * `messages` of `text`, each unknown decoration placed on the `!` that opens it (the n-th report of a name on its
 * n-th use), then in line and column order. A report whose decoration is not found stays without a place, last.
 */
export function placeDecorations(messages: readonly AbcBlockMessage[], text: string): AbcBlockMessage[] {
  if (!messages.some((m) => m.line === null && UNKNOWN_DECORATION.test(m.message))) {
    return [...messages];
  }
  const decorations = decorationsOf(text);
  const used = new Set<(typeof decorations)[number]>();
  const placed = messages.map((m): AbcBlockMessage => {
    const name = m.line === null ? UNKNOWN_DECORATION.exec(m.message)?.[1] : undefined;
    const found = name === undefined ? undefined : decorations.find((d) => d.name === name && !used.has(d));
    if (!found) {
      return m;
    }
    used.add(found);
    return { ...m, line: found.line, column: found.column };
  });
  const rank = (n: number | null) => n ?? Number.POSITIVE_INFINITY;
  return placed.sort((a, b) => rank(a.line) - rank(b.line) || rank(a.column) - rank(b.column));
}
