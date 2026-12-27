import { canonicalOffset, type RenderedOffset, renderedOffset } from "./offsets.js";
import { withoutScriptDirectives } from "./scriptDirectives.js";
import { SourceOffsets, type SourceRemoval } from "./sourceOffsets.js";

/**
 * abc2svg reads no space inside a chord: `[G2 B]2` is "' ' is not a note", the G dropped and `]2` taken for a bar
 * line. abcjs reads the chord, and so does every musician. Owner decision (docs/SCORE-ENGINE.md, section 5.32): the
 * app takes those spaces out before abc2svg reads the text, for the drawing and the model alike, and maps every
 * offset abc2svg reports back to the text given, as the sanitizer's steps are mapped (`SourceOffsets`).
 */

/** A field line (`T:`, `w:`, `K:`…) or a comment line: no chord there. */
const NOT_MUSIC = /^(?:[A-Za-z+]:|%)/;
/** What follows the `[` of an inline field (`[K:G]`), an ending (`[1`, `[2`) or a bar line (`[|`, `[]`): no chord. */
const NOT_CHORD = /^(?:[A-Za-z]:|[\d|\]])/;
const SPACE = /[ \t]/;

/** The spaces written inside the chords of `text`, outside their quoted texts and `!…!` decorations. */
export function chordSpaces(text: string): SourceRemoval[] {
  const removals: SourceRemoval[] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    if (!NOT_MUSIC.test(line)) {
      chordSpacesInLine(line, lineStart, removals);
    }
    lineStart += line.length + 1;
  }
  return removals;
}

function chordSpacesInLine(line: string, offset: number, removals: SourceRemoval[]): void {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      quoted = !quoted;
    }
    if (quoted) {
      continue;
    }
    if (c === "%") {
      return;
    }
    if (c === "!" || c === "+") {
      const close = line.indexOf(c, i + 1);
      if (close > i) {
        i = close;
      }
      continue;
    }
    if (c !== "[" || NOT_CHORD.test(line.slice(i + 1, i + 3))) {
      continue;
    }
    const close = line.indexOf("]", i + 1);
    if (close < 0) {
      return;
    }
    let inQuote = false;
    for (let j = i + 1; j < close; j++) {
      const d = line[j];
      if (d === '"') {
        inQuote = !inQuote;
      }
      if (inQuote) {
        continue;
      }
      if (d === "!" || d === "+") {
        const end = line.indexOf(d, j + 1);
        if (end > j && end < close) {
          j = end;
        }
        continue;
      }
      if (!SPACE.test(d)) {
        continue;
      }
      let k = j;
      while (k < close && SPACE.test(line[k])) {
        k++;
      }
      removals.push({ at: offset + j, length: k - j });
      j = k - 1;
    }
    i = close;
  }
}

/** The text abc2svg reads for `given`, and the way back; `toGiven` and `toRead` are null when the two are the same. */
export interface Abc2svgText {
  readonly text: string;
  readonly toGiven: ((offset: number) => RenderedOffset) | null;
  readonly toRead: ((offset: number) => number) | null;
}

/**
 * What abc2svg reads for `given`: its script directives made comments, of the same length (scriptDirectives.ts),
 * then the spaces inside its chords taken out.
 */
export function abc2svgText(given: string): Abc2svgText {
  const safe = withoutScriptDirectives(given);
  const removals = chordSpaces(safe);
  if (removals.length === 0) {
    return { text: safe, toGiven: null, toRead: null };
  }
  let text = "";
  let from = 0;
  for (const cut of removals) {
    text += safe.slice(from, cut.at);
    from = cut.at + cut.length;
  }
  text += safe.slice(from);
  const map = SourceOffsets.removing(removals);
  return {
    text,
    toGiven: (offset) => renderedOffset(map.toCanonical(renderedOffset(offset))),
    toRead: (offset) => map.toRendered(canonicalOffset(offset)),
  };
}
