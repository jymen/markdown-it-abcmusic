import { readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { nodeAbc2svg } from "../src/engine/node.js";
import { resolveOptions } from "../src/options.js";
import { blockText, blockTunes } from "../src/render.js";
import {
  DEFAULT_PROGRAM,
  DEFAULT_PROGRAM_LINE,
  shippedProgram,
  TRAD_PROGRAMS,
  useShippedPrograms,
} from "../src/tradInstruments.js";
import { renderMarkdown } from "./helpers.js";

interface Symbol {
  subtype?: string;
  instr?: number;
  v?: number;
  istart?: number;
  type?: number;
  ts_prev?: Symbol;
  ts_next?: Symbol;
}

/** The tunes of `abc` as Play reads them: the default program line first, then the block's text. */
function played(abc: string): Symbol[] {
  const engine = nodeAbc2svg();
  const options = resolveOptions({ play: true });
  const drawn = blockText(abc, options);
  const text = { ...drawn, text: `${DEFAULT_PROGRAM_LINE}${drawn.text}` };
  engine.modules.load(
    text.text,
    () => undefined,
    () => undefined,
  );
  const symbols: Symbol[] = [];
  for (const [first] of blockTunes(engine, text, options)) {
    useShippedPrograms(first);
    let symbol = first as Symbol | undefined;
    while (symbol?.ts_prev) {
      symbol = symbol.ts_prev;
    }
    for (; symbol; symbol = symbol.ts_next) {
      symbols.push(symbol);
    }
  }
  return symbols;
}

const programs = (symbols: Symbol[]) =>
  symbols.filter((s) => s.subtype === "midiprog").map((s) => [s.v, s.instr] as const);

const TWO_VOICES = "X:1\nT:Two\nM:4/4\nL:1/8\nK:G\nV:1\nGABc defg|\nV:2\nB,CDE FGAB|\n";

describe("the traditional instruments", () => {
  it("are exactly the sound font files the package ships", () => {
    const folder = new URL("../vendor/abc2svg/Scc1t2/", import.meta.url);
    const files = readdirSync(folder)
      .map((name) => Number(name.replace(/\.js$/, "")))
      .sort((a, b) => a - b);
    expect(files).toEqual(Object.keys(TRAD_PROGRAMS).map(Number));
    expect(DEFAULT_PROGRAM in TRAD_PROGRAMS).toBe(true);
  });

  it("give the default, the flute, to every voice that names no instrument", () => {
    expect(DEFAULT_PROGRAM).toBe(73);
    const voices = new Set(programs(played(TWO_VOICES)).map(([v, instr]) => `${v}:${instr}`));
    expect(voices).toEqual(new Set(["0:73", "1:73"]));
  });

  it("keep a voice's own shipped instrument, after the default", () => {
    const abc = "X:1\nT:Fiddle\nM:4/4\nL:1/8\nK:G\nV:1\n%%MIDI program 110\nGABc defg|\nV:2\nB,CDE FGAB|\n";
    const first = programs(played(abc)).filter(([v]) => v === 0);
    expect(first.at(-1)).toEqual([0, 110]);
  });

  it("move a program the package does not ship (piano, organ) onto the default", () => {
    expect(shippedProgram(0)).toBe(DEFAULT_PROGRAM);
    expect(shippedProgram(19)).toBe(DEFAULT_PROGRAM);
    expect(shippedProgram(105)).toBe(105);
    const abc = "X:1\nT:Piano\nM:4/4\nL:1/8\nK:G\n%%MIDI program 0\nGABc defg|\n";
    expect(programs(played(abc)).every(([, instr]) => instr === DEFAULT_PROGRAM)).toBe(true);
  });

  it("leave the note offsets the player reports one default line after the drawing's note boxes", () => {
    const drawn = new JSDOM(renderMarkdown(`:::abc\n${TWO_VOICES}:::\n`, { play: true })).window.document;
    const boxes = new Set(
      [...drawn.querySelectorAll("rect.abc-music__note")].map((box) => Number(box.getAttribute("data-abc-music-note"))),
    );
    const notes = played(TWO_VOICES)
      .filter((s) => typeof s.istart === "number" && s.subtype === undefined && s.type !== undefined)
      .map((s) => (s.istart as number) - DEFAULT_PROGRAM_LINE.length)
      .filter((offset) => boxes.has(offset));
    expect(boxes.size).toBe(16);
    expect(new Set(notes)).toEqual(boxes);
  });
});
