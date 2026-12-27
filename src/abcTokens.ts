/*
 * AbcMusicStudio's ABC token reader (its `src/lib/codemirror/abcTokens.ts`), moved here unchanged: the app's editor
 * colours, its hover help and the guide's examples read ABC through it, and this package colours a block that could
 * not be drawn with it. Pure: no CodeMirror, no DOM. Until the app imports it from this package (plan phase 5), a
 * change here is made in the app too.
 */

/**
 * The ABC token reader: what each stretch of a line of ABC is. The editor's
 * colours, its hover help and the guide's examples all read ABC through it,
 * so ABC is classified in one place (docs/abc-help-and-editor/phase-01-token-reader.md).
 *
 * Every character of a line belongs to exactly one token. `symbol` is the form
 * the Quick Reference (`src/lib/help/abcQuickReference.ts`) writes the thing in,
 * the key hover help looks up.
 */

export const AbcTokenKind = {
  accidental: "accidental",
  annotation: "annotation",
  bar: "bar",
  chord: "chord",
  comment: "comment",
  decoration: "decoration",
  directive: "directive",
  ending: "ending",
  field: "field",
  fieldValue: "fieldValue",
  grace: "grace",
  inlineField: "inlineField",
  length: "length",
  lyrics: "lyrics",
  note: "note",
  repeat: "repeat",
  rest: "rest",
  slurTie: "slurTie",
  text: "text",
  tuplet: "tuplet",
} as const;

export type AbcTokenKind = (typeof AbcTokenKind)[keyof typeof AbcTokenKind];

export interface AbcToken {
  /** Offset in the line, inclusive. */
  readonly from: number;
  readonly kind: AbcTokenKind;
  readonly symbol: string;
  /** Offset in the line, exclusive. */
  readonly to: number;
}

/** What a line cannot know alone. `inHeader` is true outside a tune's body: the file header and each tune's header. */
export interface AbcLineContext {
  readonly inHeader: boolean;
  readonly inTextBlock: boolean;
}

export interface AbcLineTokens {
  readonly next: AbcLineContext;
  readonly tokens: AbcToken[];
}

export const ABC_START_CONTEXT: AbcLineContext = {
  inHeader: true,
  inTextBlock: false,
};

/** A music fragment with no header, such as a guide example's body. */
export const ABC_BODY_CONTEXT: AbcLineContext = {
  inHeader: false,
  inTextBlock: false,
};

/** The Quick Reference row for a note and its octave marks. */
export const NOTE_SYMBOL = "C,, C, C c c' c''";
/** The Quick Reference row for the brackets of a chord of notes. */
export const NOTE_CHORD_SYMBOL = "[ceg]";
export const ENDING_SYMBOL = "[1 [2";
export const SLUR_SYMBOL = "( )";
export const WHITESPACE_SYMBOL = " ";

/** Field letters a tune's body accepts on a line of their own; any other `G:` there is music. */
const BODY_FIELDS = new Set("IKLMmNPQRrsTUVWwX+");
const SHORT_DECORATIONS = new Set("~HLMOPSTJRuv");
const RESTS = new Set("zZxXy");
const ANNOTATION_PLACES = new Set("^_<>@");
const CHORD_NAME = /^\(?[A-Ga-g][#b♯♭]?/;
const END_TEXT = /^%%endtext\b/;
const DIRECTIVE_NAME = /^%%(\S*)/;
const FIELD_LINE = /^([A-Za-z+]):/;

export function readAbcTokens(line: string, context: AbcLineContext): AbcLineTokens {
  if (context.inTextBlock) {
    if (END_TEXT.test(line)) {
      return {
        next: { ...context, inTextBlock: false },
        tokens: whole(line, AbcTokenKind.directive, "%%endtext"),
      };
    }
    return {
      next: context,
      tokens: whole(line, AbcTokenKind.text, "%%begintext"),
    };
  }
  if (line.startsWith("%%")) {
    const name = DIRECTIVE_NAME.exec(line)?.[1] ?? "";
    return {
      next: name === "begintext" ? { ...context, inTextBlock: true } : context,
      tokens: whole(line, AbcTokenKind.directive, `%%${name}`),
    };
  }
  if (line.startsWith("%")) {
    return { next: context, tokens: whole(line, AbcTokenKind.comment, "%") };
  }
  if (line.trim() === "") {
    return {
      next: { ...context, inHeader: true },
      tokens: whole(line, AbcTokenKind.text, WHITESPACE_SYMBOL),
    };
  }

  const fieldLetter = FIELD_LINE.exec(line)?.[1];
  if (fieldLetter !== undefined && (context.inHeader || BODY_FIELDS.has(fieldLetter))) {
    return {
      next: nextAfterField(fieldLetter, context),
      tokens: readFieldLine(line, fieldLetter),
    };
  }
  if (context.inHeader) {
    return {
      next: context,
      tokens: splitComment(line, 0, AbcTokenKind.text, "text"),
    };
  }
  return { next: context, tokens: new BodyReader(line).read() };
}

function nextAfterField(letter: string, context: AbcLineContext): AbcLineContext {
  if (letter === "X") {
    return { ...context, inHeader: true };
  }
  if (letter === "K" && context.inHeader) {
    return { ...context, inHeader: false };
  }
  return context;
}

function whole(line: string, kind: AbcTokenKind, symbol: string): AbcToken[] {
  return line.length === 0 ? [] : [{ from: 0, kind, symbol, to: line.length }];
}

function readFieldLine(line: string, letter: string): AbcToken[] {
  const symbol = `${letter}:`;
  const valueKind = letter === "w" || letter === "W" ? AbcTokenKind.lyrics : AbcTokenKind.fieldValue;
  return [{ from: 0, kind: AbcTokenKind.field, symbol, to: 2 }, ...splitComment(line, 2, valueKind, symbol)];
}

/** `line` from `start` as one token, a trailing `%` comment split off. */
function splitComment(line: string, start: number, kind: AbcTokenKind, symbol: string): AbcToken[] {
  const comment = commentStart(line, start);
  const tokens: AbcToken[] = [];
  if (comment > start) {
    tokens.push({ from: start, kind, symbol, to: comment });
  }
  if (comment < line.length) {
    tokens.push({
      from: comment,
      kind: AbcTokenKind.comment,
      symbol: "%",
      to: line.length,
    });
  }
  return tokens;
}

function commentStart(line: string, start: number): number {
  for (let i = start; i < line.length; i += 1) {
    if (line[i] === "%" && line[i - 1] !== "\\") {
      return i;
    }
  }
  return line.length;
}

/** One music line of a tune's body, read left to right. */
class BodyReader {
  readonly tokens: AbcToken[] = [];
  readonly line: string;
  pos = 0;

  constructor(line: string) {
    this.line = line;
  }

  read(): AbcToken[] {
    while (this.pos < this.line.length) {
      const c = this.at();
      (BODY_STEPS.get(c) ?? readPlainText)(this, this.at(1), c);
    }
    return this.tokens;
  }

  at(offset = 0): string {
    return this.line[this.pos + offset] ?? "";
  }

  take(length: number, kind: AbcTokenKind, symbol: string): void {
    this.tokens.push({ from: this.pos, kind, symbol, to: this.pos + length });
    this.pos += length;
  }

  /** `pattern` must be sticky (`y`); its match at the current position, or one character. */
  matchHere(pattern: RegExp): string {
    pattern.lastIndex = this.pos;
    return pattern.exec(this.line)?.[0] ?? this.at();
  }

  takeMatch(pattern: RegExp, kind: AbcTokenKind, symbol?: string): void {
    const text = this.matchHere(pattern);
    this.take(text.length, kind, symbol ?? text);
  }

  /** From the current position to just after the next `close`, or to the line's end. */
  spanTo(close: string): number {
    const end = this.line.indexOf(close, this.pos + 1);
    return end < 0 ? this.line.length - this.pos : end + 1 - this.pos;
  }

  takeRest(kind: AbcTokenKind, symbol: string): void {
    this.take(this.line.length - this.pos, kind, symbol);
  }
}

/** Reads one token at the reader's position, `c` being its character and `next` the one after. */
type BodyStep = (reader: BodyReader, next: string, c: string) => void;

const WHITESPACE = /[ \t]+/y;
const NOTE = /[A-Ga-g][,']*/y;
const LENGTH = /[\d/]+/y;
const BROKEN_RHYTHM = /[<>]+/y;
const BRACKET_ENDING = /\[\d[\d,-]*/y;
const ENDING_NUMBER = /\d[\d,-]*/y;
const TUPLET = /\(\d+(?::\d*){0,2}/y;
const DIGIT = /\d/;
const LETTER = /[A-Za-z]/;
const DECORATION_BREAKER = /[\s|]/;

const readPlainText: BodyStep = (r, _next, c) => r.take(1, AbcTokenKind.text, c);

const readQuoted: BodyStep = (r) => {
  const length = r.spanTo('"');
  const inner = r.line.slice(r.pos + 1, r.pos + length - 1);
  const place = inner[0] ?? "";
  if (ANNOTATION_PLACES.has(place)) {
    r.take(length, AbcTokenKind.annotation, place === "@" ? '"@x,y ..."' : `"${place}..."`);
  } else if (CHORD_NAME.test(inner)) {
    r.take(length, AbcTokenKind.chord, inner);
  } else {
    r.take(length, AbcTokenKind.annotation, '"..."');
  }
};

/** `!trill!` or `+trill+`; a lone `!` (an old line-break mark) or `+` is text. */
const readLongDecoration: BodyStep = (r, _next, mark) => {
  const end = r.line.indexOf(mark, r.pos + 1);
  const name = end < 0 ? "" : r.line.slice(r.pos + 1, end);
  if (name === "" || DECORATION_BREAKER.test(name)) {
    r.take(1, AbcTokenKind.text, mark);
  } else {
    r.take(end + 1 - r.pos, AbcTokenKind.decoration, `!${name}!`);
  }
};

/** A bar line or repeat run (`|`, `||`, `[|`, `|]`, `|:`, `:|`, `::`, `.|`), and the ending number after it. */
const readBar: BodyStep = (r) => {
  let end = r.pos;
  if (r.line[end] === "[") {
    end += 1;
  }
  if (r.line[end] === ".") {
    end += 1;
  }
  while (r.line[end] === "|" || r.line[end] === ":") {
    end += 1;
  }
  if (r.line[end] === "]") {
    end += 1;
  }
  const text = r.line.slice(r.pos, end);
  r.take(text.length, text.includes(":") ? AbcTokenKind.repeat : AbcTokenKind.bar, text);
  if (text.endsWith("|") && DIGIT.test(r.at())) {
    r.takeMatch(ENDING_NUMBER, AbcTokenKind.ending, ENDING_SYMBOL);
  }
};

const readOpenBracket: BodyStep = (r, next, c) => {
  if (LETTER.test(next) && r.at(2) === ":") {
    r.take(r.spanTo("]"), AbcTokenKind.inlineField, `${next}:`);
  } else if (next === "|") {
    readBar(r, next, c);
  } else if (DIGIT.test(next)) {
    r.takeMatch(BRACKET_ENDING, AbcTokenKind.ending, ENDING_SYMBOL);
  } else {
    r.take(1, AbcTokenKind.note, NOTE_CHORD_SYMBOL);
  }
};

const readOpenParen: BodyStep = (r, next) => {
  if (DIGIT.test(next)) {
    const text = r.matchHere(TUPLET);
    r.take(text.length, AbcTokenKind.tuplet, text.includes(":") ? "(p:q:r" : "(3");
  } else {
    r.take(1, AbcTokenKind.slurTie, SLUR_SYMBOL);
  }
};

const readDot: BodyStep = (r, next, c) => {
  if (next === "-") {
    r.take(2, AbcTokenKind.slurTie, ".-");
  } else if (next === "(") {
    r.take(2, AbcTokenKind.slurTie, ".( )");
  } else if (next === "|") {
    readBar(r, next, c);
  } else {
    r.take(1, AbcTokenKind.decoration, ".");
  }
};

const readSharpOrFlat: BodyStep = (r, next, c) => {
  const double = next === c;
  r.take(double ? 2 : 1, AbcTokenKind.accidental, double ? c + c : c);
};

const BODY_STEPS = new Map<string, BodyStep>([
  [" ", (r) => r.takeMatch(WHITESPACE, AbcTokenKind.text, WHITESPACE_SYMBOL)],
  ["\t", (r) => r.takeMatch(WHITESPACE, AbcTokenKind.text, WHITESPACE_SYMBOL)],
  ["%", (r) => r.takeRest(AbcTokenKind.comment, "%")],
  ['"', readQuoted],
  ["!", readLongDecoration],
  ["+", readLongDecoration],
  ["[", readOpenBracket],
  ["]", (r) => r.take(1, AbcTokenKind.note, NOTE_CHORD_SYMBOL)],
  ["|", readBar],
  [":", readBar],
  ["{", (r, next) => r.take(r.spanTo("}"), AbcTokenKind.grace, next === "/" ? "{/g}" : "{g}")],
  ["(", readOpenParen],
  [")", (r) => r.take(1, AbcTokenKind.slurTie, SLUR_SYMBOL)],
  ["-", (r) => r.take(1, AbcTokenKind.slurTie, "-")],
  [".", readDot],
  ["^", readSharpOrFlat],
  ["_", readSharpOrFlat],
  ["=", (r) => r.take(1, AbcTokenKind.accidental, "=")],
  [">", (r) => r.takeMatch(BROKEN_RHYTHM, AbcTokenKind.length)],
  ["<", (r) => r.takeMatch(BROKEN_RHYTHM, AbcTokenKind.length)],
  ["&", (r) => r.take(1, AbcTokenKind.bar, "&")],
  ...[..."ABCDEFGabcdefg"].map((c): [string, BodyStep] => [
    c,
    (r) => r.takeMatch(NOTE, AbcTokenKind.note, NOTE_SYMBOL),
  ]),
  ...[...RESTS].map((c): [string, BodyStep] => [c, (r) => r.take(1, AbcTokenKind.rest, c)]),
  ...[..."0123456789/"].map((c): [string, BodyStep] => [c, (r) => r.takeMatch(LENGTH, AbcTokenKind.length)]),
  ...[...SHORT_DECORATIONS].map((c): [string, BodyStep] => [c, (r) => r.take(1, AbcTokenKind.decoration, c)]),
]);
