import { abc2svgText } from "./chordSpaces.js";
import { numberFirstLines } from "./firstLineNumber.js";
import { withoutScriptDirectives } from "./scriptDirectives.js";
import { HEADING_FONTS, layOutHeadings } from "./titleHeading.js";
import type { Abc2svgGlobal, Abc2svgInstance, Abc2svgModelVoice, Abc2svgTune, Abc2svgUser } from "./types.js";

/**
 * One abc2svg drawing: the SVG markup and abc2svg's messages. This is the drawing path of AbcMusicStudio's
 * `abc2svgDraw` (its `src/utils/scoreEngine/abc2svg/draw.ts`) as a markdown block uses it: no hit rectangles, no
 * staves taken apart for a tablature, no print template, every tune of the text drawn. What is kept produces the
 * same SVG the app draws for a `:::abc` block (test/parity.test.ts).
 */

export interface Abc2svgMessage {
  readonly message: string;
  /** abc2svg's line, counted from 0, in the text given. */
  readonly line: number;
  readonly column: number;
}

export interface Abc2svgDrawing {
  /** Every <svg> abc2svg wrote, concatenated: one per block (title, system, text). */
  readonly markup: string;
  readonly messages: readonly Abc2svgMessage[];
  /** abc2svg's play data, one entry per tune drawn (`Abc.tunes`), for its sound module. */
  readonly tunes: readonly Abc2svgTune[];
}

/**
 * The drawing's width and room, in place of abc2svg's 21 cm page. They are set before the text is read, so the
 * `%%pagewidth`, `%%staffwidth`, `%%leftmargin`, `%%rightmargin` and `%%scale` a score writes still win.
 */
export interface Abc2svgLayout {
  /** Width of the whole drawing in px (`%%pagewidth`). */
  readonly width: number;
  /** Room left and right of the staves in px (`%%leftmargin`, `%%rightmargin`); abc2svg's 1.4 cm where absent. */
  readonly padding?: { readonly left?: number; readonly right?: number };
  /** `%%scale` as an ABC file writes it; abc2svg's own size is 0.75. */
  readonly scale?: number;
  /** `%%stretchlast`: the last system is stretched to the full width when it lacks less than this fraction of it. */
  readonly stretchLast?: number;
  /** `%%infoline`: `R:` (and `A:`) printed under the composer, which abc2svg leaves out by default. */
  readonly infoLine?: boolean;
  /** Header fields drawn on top of abc2svg's own `CMOPQsTWw` (`%%writefields <letters> 1`). */
  readonly writeFields?: string;
  /** The tune heading of titleHeading.ts: a title fitted to the width, rhythm and origin on one line under it. */
  readonly heading?: boolean;
}

/** `%%stretchlast` for every drawing (AbcMusicStudio, docs/SCORE-ENGINE.md, section 5.29). */
export const ABC2SVG_STRETCH_LAST = 0.55;

/**
 * The layout that draws a score at the size abcjs drew it at `staffwidth` `staffWidth`: abcjs pads its staff with 15
 * units each side and spaces its staff lines 7.75 units apart; abc2svg's lines are 8 × `%%scale` apart, so `%%scale`
 * 0.96875 on the same padded width puts them 7.75 units apart too. `R:` printed (`%%infoline`), and `B:`, `S:`, `D:`,
 * `N:`, `Z:` and `H:` under the tune (`%%writefields`), as abcjs does.
 */
export const abcjsSizedLayout = (staffWidth: number): Abc2svgLayout => ({
  width: staffWidth + 30,
  padding: { left: 15, right: 15 },
  scale: 0.96875,
  stretchLast: ABC2SVG_STRETCH_LAST,
  infoLine: true,
  writeFields: "BSDNZH",
  heading: true,
});

export interface Abc2svgDrawOptions {
  /** Width, room and scale; abc2svg's A4 page at its own scale when absent. */
  readonly layout?: Abc2svgLayout;
  /**
   * The suffix of the drawing's font classes, in place of this process's counter (`-d1`, `-d2`…). A drawing shown
   * on a page that draws its own needs one that page's counter never gives.
   */
  readonly fontClassSuffix?: string;
  /**
   * An invisible box over each note and rest, `<rect class="abc-music__note" data-abc-music-note="<offset>"
   * fill-opacity="0" …>`, the offset being the symbol's in the text abc2svg read (what its player reports while a
   * note sounds). The rest of the drawing is unchanged. abc2svg's own `follow` module draws the same boxes.
   */
  readonly noteBoxes?: boolean;
}

/** The symbols a note box is drawn for. */
const BOXED = new Set(["note", "rest"]);

function applyLayout(abc: Abc2svgInstance, layout: Abc2svgLayout): void {
  abc.set_format("pagewidth", `${layout.width}px`);
  if (layout.padding?.left !== undefined) {
    abc.set_format("leftmargin", `${layout.padding.left}px`);
  }
  if (layout.padding?.right !== undefined) {
    abc.set_format("rightmargin", `${layout.padding.right}px`);
  }
  if (layout.scale !== undefined) {
    abc.set_format("scale", String(layout.scale));
  }
  if (layout.stretchLast !== undefined) {
    abc.set_format("stretchlast", String(layout.stretchLast));
  }
  if (layout.infoLine) {
    abc.set_format("infoline", "1");
  }
  if (layout.writeFields) {
    abc.set_format("writefields", `${layout.writeFields} 1`);
  }
  if (layout.heading) {
    for (const [name, value] of Object.entries(HEADING_FONTS)) {
      abc.set_format(name, value);
    }
  }
}

/**
 * A voice with no clef written is drawn as abcjs draws it: with the clef of a voice it shares its staff with, when
 * that one has a clef written, else on a treble staff. abc2svg gives such a voice its "auto" clef instead, which
 * switches clef in the middle of a line when the notes move. A clef the score writes, `clef=auto` included, carries
 * its offset (`istart`); abc2svg's default does not, so only the default is changed. Done in `get_abcmodel`, before
 * abc2svg settles the clefs while it draws.
 */
type MutableClef = {
  clef_type?: string;
  clef_line?: number;
  clef_auto?: boolean;
  istart?: number;
};

function abcjsDefaultClefs(voices: readonly Abc2svgModelVoice[]): void {
  const written = (clef: MutableClef | undefined): clef is MutableClef =>
    clef?.istart !== undefined && clef.clef_type !== "a";
  const staffClef = new Map<number, MutableClef>();
  for (const voice of voices) {
    const clef: MutableClef | undefined = voice.clef;
    if (written(clef) && !staffClef.has(voice.st ?? 0)) {
      staffClef.set(voice.st ?? 0, clef);
    }
  }
  for (const voice of voices) {
    const clef: MutableClef | undefined = voice.clef;
    if (clef?.clef_type !== "a" || clef.istart !== undefined) {
      continue;
    }
    const shared = staffClef.get(voice.st ?? 0);
    clef.clef_type = shared?.clef_type ?? "t";
    clef.clef_line = shared?.clef_line ?? 2;
    clef.clef_auto = false;
  }
}

/**
 * abc2svg keeps one font table for every drawing (`abc2svg.font_tb`) and appends each drawing's fonts to it. Each
 * drawing starts with an empty table instead, and its font classes (`f0`, `f1`… again every time) get a suffix of
 * their own, so two drawings in one document never restyle each other's text. Only the class attributes and the
 * stylesheets are rewritten, never the text drawn.
 */
let drawings = 0;
const FONT_CLASS_TOKEN = /(?<=\sclass="(?:[^"]*\s)?)f\d+\w*(?=[\s"])/g;
const STYLESHEET = /<style>[\s\S]*?<\/style>/g;
const FONT_CLASS_RULE = /\.f\d+\w*(?=[\s{.,:])/g;

/** Empties abc2svg's shared font table, before each drawing. */
export function resetFontTable(engine: Abc2svgGlobal): void {
  engine.font_tb = [];
  engine.font_st = {};
}

function startDrawing(engine: Abc2svgGlobal, given?: string): (svg: string) => string {
  resetFontTable(engine);
  drawings++;
  const suffix = given ?? `-d${drawings}`;
  return (svg) =>
    svg
      .replace(FONT_CLASS_TOKEN, (token) => token + suffix)
      .replace(STYLESHEET, (sheet) => sheet.replace(FONT_CLASS_RULE, (rule) => rule + suffix));
}

/**
 * The tunhd module writes each heading item as a `<text>` holding its fields as `<tspan>`s in their own fonts. An
 * item that is one field alone (a title, a composer) is given back as abc2svg's own heading writes it, one `<text>`
 * in the field's font.
 */
const SOLE_SPAN = /<text class="f\d+"([^>]*)><tspan class="(f\d+)">([^<]*)<\/tspan><\/text>/g;
const soleSpans = (svg: string): string => svg.replace(SOLE_SPAN, '<text class="$2"$1>$3</text>');

/** A score that lays out its own heading. */
const OWN_TITLE_FORMAT = /^[ \t]*(?:%%|I:)titleformat\b/m;

const LINE_BREAK = /\n/g;

/**
 * Draws `text` with abc2svg. The modules its `%%` directives need must be loaded already
 * (`engine.modules.load`). Script directives are made comments first (scriptDirectives.ts), and spaces inside chords
 * taken out (chordSpaces.ts); message columns are given back in `text`.
 */
export function abc2svgDraw(engine: Abc2svgGlobal, text: string, options: Abc2svgDrawOptions = {}): Abc2svgDrawing {
  const read = abc2svgText(text);
  const { toGiven } = read;
  const drawn = drawText(engine, read.text, options);
  if (!toGiven) {
    return drawn;
  }
  const lineStarts = [0, ...[...read.text.matchAll(LINE_BREAK)].map((m) => m.index + 1)];
  return {
    ...drawn,
    messages: drawn.messages.map((m) => {
      const start = lineStarts[m.line] ?? 0;
      return { ...m, column: toGiven(start + m.column) - toGiven(start) };
    }),
  };
}

/** The `X:` line abc2svg needs to draw a text with none. */
const NUMBER_LINE = "X:1\n";
const X_LINE = /^X:/m;

/**
 * A text with no `X:` line is one tune: abc2svg draws nothing without one, so it is handed the text with an `X:`
 * line after its leading white space, and the message lines are moved back to the text given.
 */
function drawText(engine: Abc2svgGlobal, text: string, options: Abc2svgDrawOptions): Abc2svgDrawing {
  if (X_LINE.test(text) || text.trim() === "") {
    return drawRead(engine, text, options);
  }
  const lead = text.length - text.trimStart().length;
  // abc2svg's message lines count from 0; the added line is line `numberLine`.
  const numberLine = text.slice(0, lead).match(LINE_BREAK)?.length ?? 0;
  // Guarded again once the line is in: leading spaces before `%%beginjs` kept it off a line start for the guard, and
  // the inserted line put it on one (automated review, 2026-12-27). Same length, so the offsets hold.
  const read = withoutScriptDirectives(`${text.slice(0, lead)}${NUMBER_LINE}${text.slice(lead)}`);
  const drawn = drawRead(engine, read, options);
  return {
    ...drawn,
    messages: drawn.messages.map((m) => (m.line > numberLine ? { ...m, line: m.line - 1 } : m)),
  };
}

function drawRead(engine: Abc2svgGlobal, given: string, options: Abc2svgDrawOptions): Abc2svgDrawing {
  // The exact text abc2svg reads, guarded here at the call (automated review, 2026-12-27): a transform between an
  // earlier guard and this point (an added X: line, chord spaces taken out) could put a directive back together.
  // Same length, so every offset holds.
  const text = withoutScriptDirectives(given);
  let markup = "";
  const messages: Abc2svgMessage[] = [];
  const scoped = startDrawing(engine, options.fontClassSuffix);
  const user: Abc2svgUser = {
    img_out: (svg) => {
      markup += scoped(soleSpans(svg));
    },
    errmsg: (message, line, column) => {
      messages.push({ message, line, column });
    },
    read_file: () => undefined,
    get_abcmodel: (_first, voices) => {
      abcjsDefaultClefs(voices);
    },
  };
  if (options.noteBoxes) {
    user.anno_stop = (type, start, _stop, x, y, w, h) => {
      if (!BOXED.has(type)) {
        return;
      }
      abc.out_svg(`<rect class="abc-music__note" data-abc-music-note="${start}" fill-opacity="0" x="`);
      abc.out_sxsy(x, '" y="', y);
      abc.out_svg(`" width="${w.toFixed(2)}" height="${abc.sh(h).toFixed(2)}"/>\n`);
    };
  }
  const abc = new engine.Abc(user);
  if (options.layout) {
    applyLayout(abc, options.layout);
  }
  if (options.layout?.heading) {
    layOutHeadings(engine, abc, OWN_TITLE_FORMAT.test(text));
  }
  abc.tosvg("abc2svg", text);
  // abc2svg leaves the first line unnumbered; a score numbering its lines reads "1" there too.
  return { markup: numberFirstLines(markup), messages, tunes: abc.tunes ?? [] };
}
