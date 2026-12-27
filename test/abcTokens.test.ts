import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ABC_DIRECTIVES } from "../src/abcDirectives.js";
import {
  ABC_BODY_CONTEXT,
  ABC_START_CONTEXT,
  type AbcLineContext,
  type AbcToken,
  AbcTokenKind,
  ENDING_SYMBOL,
  NOTE_CHORD_SYMBOL,
  NOTE_SYMBOL,
  readAbcTokens,
  SLUR_SYMBOL,
} from "../src/abcTokens.js";

type Seen = Pick<AbcToken, "kind" | "symbol"> & { text: string };

function body(line: string): Seen[] {
  return readAbcTokens(line, ABC_BODY_CONTEXT).tokens.map((t) => ({
    kind: t.kind,
    symbol: t.symbol,
    text: line.slice(t.from, t.to),
  }));
}

function tokenOf(line: string, text: string): Seen | undefined {
  return body(line).find((t) => t.text === text);
}

/** Reads a whole file the way the editor does, line after line, the context flowing down. */
function readFile(abc: string): { line: string; context: AbcLineContext; tokens: AbcToken[] }[] {
  let context = ABC_START_CONTEXT;
  return abc.split("\n").map((line) => {
    const result = readAbcTokens(line, context);
    const read = { context, line, tokens: result.tokens };
    context = result.next;
    return read;
  });
}

function expectFullCoverage(line: string, tokens: AbcToken[]): void {
  let at = 0;
  for (const token of tokens) {
    expect(token.from, `gap or overlap at ${at} in ${JSON.stringify(line)}`).toBe(at);
    expect(token.to, `empty token in ${JSON.stringify(line)}`).toBeGreaterThan(token.from);
    at = token.to;
  }
  expect(at, `uncovered tail of ${JSON.stringify(line)}`).toBe(line.length);
}

describe("readAbcTokens, one case per kind", () => {
  it("reads a header field and its value", () => {
    const { tokens } = readAbcTokens("T:The Kesh", ABC_START_CONTEXT);
    expect(tokens).toEqual([
      { from: 0, kind: AbcTokenKind.field, symbol: "T:", to: 2 },
      { from: 2, kind: AbcTokenKind.fieldValue, symbol: "T:", to: 10 },
    ]);
  });

  it("splits a comment off a field value", () => {
    const { tokens } = readAbcTokens("M:6/8 % compound", ABC_START_CONTEXT);
    expect(tokens.map((t) => t.kind)).toEqual([AbcTokenKind.field, AbcTokenKind.fieldValue, AbcTokenKind.comment]);
  });

  it("reads an inline field", () => {
    expect(tokenOf("[K:Dmix] ABc", "[K:Dmix]")).toEqual({
      kind: AbcTokenKind.inlineField,
      symbol: "K:",
      text: "[K:Dmix]",
    });
  });

  it("reads notes with their octave marks", () => {
    expect(tokenOf("C,, c''", "C,,")).toMatchObject({
      kind: AbcTokenKind.note,
      symbol: NOTE_SYMBOL,
    });
    expect(tokenOf("C,, c''", "c''")).toMatchObject({
      kind: AbcTokenKind.note,
      symbol: NOTE_SYMBOL,
    });
  });

  it("reads accidentals", () => {
    expect(tokenOf("^^c", "^^")).toMatchObject({
      kind: AbcTokenKind.accidental,
      symbol: "^^",
    });
    expect(tokenOf("_B", "_")).toMatchObject({
      kind: AbcTokenKind.accidental,
      symbol: "_",
    });
    expect(tokenOf("=F", "=")).toMatchObject({
      kind: AbcTokenKind.accidental,
      symbol: "=",
    });
  });

  it("reads lengths and broken rhythm", () => {
    expect(tokenOf("A3/2", "3/2")).toMatchObject({ kind: AbcTokenKind.length });
    expect(tokenOf("A>B", ">")).toMatchObject({
      kind: AbcTokenKind.length,
      symbol: ">",
    });
  });

  it("reads rests", () => {
    for (const rest of ["z", "Z", "x", "y"]) {
      expect(tokenOf(`${rest} `, rest)).toMatchObject({
        kind: AbcTokenKind.rest,
        symbol: rest,
      });
    }
  });

  it("reads bar lines", () => {
    for (const bar of ["|", "||", "[|", "|]", ".|"]) {
      expect(tokenOf(`A ${bar} B`, bar)).toMatchObject({
        kind: AbcTokenKind.bar,
        symbol: bar,
      });
    }
  });

  it("reads repeats", () => {
    for (const repeat of ["|:", ":|", "::"]) {
      expect(tokenOf(`A ${repeat} B`, repeat)).toMatchObject({
        kind: AbcTokenKind.repeat,
        symbol: repeat,
      });
    }
  });

  it("reads endings after a bar and in brackets", () => {
    expect(body("|1 A :|2 B ||")).toEqual(
      expect.arrayContaining([
        { kind: AbcTokenKind.bar, symbol: "|", text: "|" },
        { kind: AbcTokenKind.ending, symbol: ENDING_SYMBOL, text: "1" },
        { kind: AbcTokenKind.repeat, symbol: ":|", text: ":|" },
        { kind: AbcTokenKind.ending, symbol: ENDING_SYMBOL, text: "2" },
      ]),
    );
    expect(tokenOf("[1 A", "[1")).toMatchObject({
      kind: AbcTokenKind.ending,
      symbol: ENDING_SYMBOL,
    });
  });

  it("reads chord symbols", () => {
    expect(tokenOf('"Am7"A2', '"Am7"')).toEqual({
      kind: AbcTokenKind.chord,
      symbol: "Am7",
      text: '"Am7"',
    });
  });

  it("reads annotations by their place", () => {
    expect(tokenOf('"^intro"E', '"^intro"')).toMatchObject({
      kind: AbcTokenKind.annotation,
      symbol: '"^..."',
    });
    expect(tokenOf('"_low"E', '"_low"')).toMatchObject({
      kind: AbcTokenKind.annotation,
      symbol: '"_..."',
    });
    expect(tokenOf('"@10,5 x"E', '"@10,5 x"')).toMatchObject({
      kind: AbcTokenKind.annotation,
      symbol: '"@x,y ..."',
    });
  });

  it("reads long and short decorations", () => {
    expect(tokenOf("!trill!c", "!trill!")).toMatchObject({
      kind: AbcTokenKind.decoration,
      symbol: "!trill!",
    });
    expect(tokenOf("+trill+c", "+trill+")).toMatchObject({
      kind: AbcTokenKind.decoration,
      symbol: "!trill!",
    });
    for (const short of ["~", ".", "H", "L", "M", "O", "P", "S", "T", "u", "v"]) {
      expect(tokenOf(`${short}c`, short)).toMatchObject({
        kind: AbcTokenKind.decoration,
        symbol: short,
      });
    }
  });

  it("leaves a lone ! line-break mark as text", () => {
    expect(tokenOf("ABc|!def|", "!")).toMatchObject({
      kind: AbcTokenKind.text,
    });
  });

  it("reads grace notes as one token", () => {
    expect(tokenOf("{g}A", "{g}")).toMatchObject({
      kind: AbcTokenKind.grace,
      symbol: "{g}",
    });
    expect(tokenOf("{/g}A", "{/g}")).toMatchObject({
      kind: AbcTokenKind.grace,
      symbol: "{/g}",
    });
  });

  it("reads tuplets", () => {
    expect(tokenOf("(3ABc", "(3")).toMatchObject({
      kind: AbcTokenKind.tuplet,
      symbol: "(3",
    });
    expect(tokenOf("(3:2:3ABc", "(3:2:3")).toMatchObject({
      kind: AbcTokenKind.tuplet,
      symbol: "(p:q:r",
    });
  });

  it("reads slurs and ties", () => {
    expect(tokenOf("(AB)", "(")).toMatchObject({
      kind: AbcTokenKind.slurTie,
      symbol: SLUR_SYMBOL,
    });
    expect(tokenOf("(AB)", ")")).toMatchObject({
      kind: AbcTokenKind.slurTie,
      symbol: SLUR_SYMBOL,
    });
    expect(tokenOf("A-A", "-")).toMatchObject({
      kind: AbcTokenKind.slurTie,
      symbol: "-",
    });
    expect(tokenOf("A.-A", ".-")).toMatchObject({
      kind: AbcTokenKind.slurTie,
      symbol: ".-",
    });
  });

  it("reads the brackets of a chord of notes", () => {
    const seen = body("[ceg]2");
    expect(seen[0]).toMatchObject({
      kind: AbcTokenKind.note,
      symbol: NOTE_CHORD_SYMBOL,
      text: "[",
    });
    expect(seen[4]).toMatchObject({
      kind: AbcTokenKind.note,
      symbol: NOTE_CHORD_SYMBOL,
      text: "]",
    });
  });

  it("reads lyrics lines", () => {
    const { tokens } = readAbcTokens("w: one two-ee", ABC_BODY_CONTEXT);
    expect(tokens.map((t) => [t.kind, t.symbol])).toEqual([
      [AbcTokenKind.field, "w:"],
      [AbcTokenKind.lyrics, "w:"],
    ]);
  });

  it("reads comments, in a line and at its end", () => {
    expect(readAbcTokens("% a note", ABC_BODY_CONTEXT).tokens[0]?.kind).toBe(AbcTokenKind.comment);
    expect(tokenOf("ABc % end", "% end")).toMatchObject({
      kind: AbcTokenKind.comment,
    });
  });

  it("reads directives", () => {
    expect(readAbcTokens("%%score (1 2)", ABC_START_CONTEXT).tokens[0]).toMatchObject({
      kind: AbcTokenKind.directive,
      symbol: "%%score",
    });
  });

  it("reads a text block as text, between its directives", () => {
    const lines = readFile("%%begintext\nA|B: plain words\n%%endtext\nX:1");
    expect(lines.map((l) => l.tokens[0]?.kind)).toEqual([
      AbcTokenKind.directive,
      AbcTokenKind.text,
      AbcTokenKind.directive,
      AbcTokenKind.field,
    ]);
  });

  it("reads music only after K:, and back to header after a blank line", () => {
    const lines = readFile("X:1\nT:A\nK:G\nGAB|\n\nGAB|");
    expect(lines[3]?.tokens[0]?.kind).toBe(AbcTokenKind.note);
    expect(lines[5]?.context.inHeader).toBe(true);
    expect(lines[5]?.tokens[0]?.kind).toBe(AbcTokenKind.text);
  });

  it("takes a note letter with a colon in the body as music, not as a field", () => {
    expect(readAbcTokens("G:|", ABC_BODY_CONTEXT).tokens[0]?.kind).toBe(AbcTokenKind.note);
    expect(readAbcTokens("K:D", ABC_BODY_CONTEXT).tokens[0]?.kind).toBe(AbcTokenKind.field);
  });
});

// The app runs these over its own scores; here, over the package's generic parity fixtures.
const FIXTURES = new URL("./fixtures/parity/", import.meta.url);
const REAL_SCORES: [string, string][] = readdirSync(FIXTURES)
  .filter((name) => name.endsWith(".abc"))
  .flatMap((name): [string, string][] => {
    const abc = readFileSync(new URL(name, FIXTURES), "utf8");
    return [
      [name, abc],
      [`default header + ${name}`, `${ABC_DIRECTIVES}\n${abc}`],
    ];
  });

/** Characters a well-formed music line may leave as plain text. */
const PLAIN_MUSIC_TEXT = new Set([" ", "\t", "\\", "\r", "`"]);

describe("readAbcTokens over real scores", () => {
  for (const [name, abc] of REAL_SCORES) {
    it(`covers every character of ${name} exactly once`, () => {
      for (const { line, tokens } of readFile(abc)) {
        expectFullCoverage(line, tokens);
      }
    });

    it(`classifies every character of ${name}'s music`, () => {
      const unread: string[] = [];
      for (const { line, context, tokens } of readFile(abc)) {
        if (context.inHeader || context.inTextBlock) {
          continue;
        }
        for (const token of tokens) {
          const text = line.slice(token.from, token.to);
          if (token.kind === AbcTokenKind.text && ![...text].every((ch) => PLAIN_MUSIC_TEXT.has(ch))) {
            unread.push(`${text} in ${line}`);
          }
        }
      }
      expect(unread).toEqual([]);
    });
  }
});
