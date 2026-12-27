/**
 * The parts of abc2svg the adapter calls (docs/SCORE-ENGINE.md, phase 11).
 * abc2svg is a script that defines one global, `abc2svg`; nothing outside
 * `src/utils/scoreEngine/abc2svg/` names it (boundary.test.ts).
 */

/** abc2svg's own symbol in a hook: what the adapter reads off it. */
export interface Abc2svgHookSymbol {
  /** The voice's index in abc2svg's voice table. */
  readonly v?: number;
  /** The staff it is drawn on, in abc2svg's staff table. */
  readonly st?: number;
  /** Its x in abc2svg's drawing units: a note's head centre, before `out_sxsy` maps it. */
  readonly x?: number;
  /** Its lowest point above its staff's bottom line, in drawing units (`anno_stop`'s y and h are built from it). */
  readonly ymn?: number;
  /** A note's heads, lowest first: `pit` with the clef applied (the staff's bottom line is 18), `shhd` a displaced head's shift. */
  readonly notes?: readonly { readonly pit: number; readonly shhd?: number }[];
  /** A grace group's grace notes, as a linked list. */
  readonly extra?: Abc2svgHookGrace;
  /** A clef's kind ("t", "b", "c", "p"), as drawn: an auto clef is settled by then. */
  readonly clef_type?: string;
  readonly clef_line?: number;
}

/** One grace note of a grace group, and the next. */
export interface Abc2svgHookGrace {
  readonly x?: number;
  readonly notes?: readonly { readonly pit: number }[];
  readonly next?: Abc2svgHookGrace;
}

/**
 * The user hooks abc2svg calls while it draws. `anno_stop` comes once per
 * drawn symbol with its source range and its box in the drawing's units.
 */
export interface Abc2svgUser {
  /** Receives each SVG block. Without it abc2svg parses and generates the tune but draws nothing (model.ts). */
  img_out?: (svg: string) => void;
  errmsg: (message: string, line: number, column: number) => void;
  read_file: (name: string) => string | undefined;
  anno_stop?: (
    type: string,
    start: number,
    stop: number | undefined,
    x: number,
    y: number,
    w: number,
    h: number,
    symbol: Abc2svgHookSymbol | undefined,
  ) => void;
  /**
   * Called once per tune after abc2svg has parsed and generated it and before
   * it draws: the time-sorted symbol list, the voice table and the tune's
   * info fields (model.ts).
   */
  get_abcmodel?: (
    tsfirst: Abc2svgModelSymbol | null,
    voices: readonly Abc2svgModelVoice[],
    names: readonly string[],
    info: Abc2svgInfo,
  ) => void;
}

/** A note head of an abc2svg note, rest or grace symbol. */
export interface Abc2svgModelNote {
  /** Diatonic pitch, middle C is 16, the voice's `octave=` applied. */
  readonly pit: number;
  /** Written accidental: 1 sharp, -1 flat, 3 natural, 2 and -2 double; a microtone is [numerator, denominator]. */
  readonly acc?: number | readonly number[];
  /** MIDI number: key, the bar's accidentals (and those carried by a tie), the clef's octave applied. */
  readonly midi?: number;
  /** Length in abc2svg's units, 1536 a whole note. */
  readonly dur: number;
  /** Set where a tie starts on this head. */
  readonly tie_ty?: number;
  /** The head the tie from this one goes to. */
  readonly tie_e?: unknown;
  /** The head the tie into this one comes from, set where a tie ends on it. */
  readonly tie_s?: unknown;
  readonly sls?: readonly Abc2svgSlur[];
}

/** A slur: the symbols it starts and ends on. */
export interface Abc2svgSlur {
  readonly ss?: Abc2svgModelSymbol;
  readonly se?: Abc2svgModelSymbol;
}

/** A chord symbol or annotation: `type` is "g" for a chord, else its placement character (`^ _ < > @`). */
export interface Abc2svgChordText {
  readonly type: string;
  readonly text: string;
  /** The text as written, before abc2svg's own substitutions. */
  readonly otext?: string;
  readonly istart?: number;
  readonly iend?: number;
}

/** One syllable of a lyric line. `ln` 1 or 2: a hyphen follows it. */
export interface Abc2svgSyllable {
  readonly t: string;
  readonly ln?: number;
}

/** A tuplet opened on a symbol: p notes in the time of q, `ro` notes long as written. */
export interface Abc2svgTuplet {
  readonly p: number;
  readonly q: number;
  readonly ro: number;
}

/**
 * One symbol of abc2svg's parsed tune, as `get_abcmodel` hands it over: only
 * the fields the model reads (model.ts). Offsets are into the text given to
 * `tosvg`; times and lengths are in abc2svg's units, 1536 a whole note.
 */
export interface Abc2svgModelSymbol {
  /** Index into abc2svg's `sym_name`: 0 bar, 1 clef, 4 grace, 5 key, 6 meter, 7 multi-bar rest, 8 note, 9 part, 10 rest, 11 spacer, 14 tempo, 16 block. */
  readonly type: number;
  readonly v: number;
  readonly istart?: number;
  readonly iend?: number;
  readonly time: number;
  readonly dur: number;
  /** Written length, broken rhythm applied, before a tuplet's scaling. */
  readonly dur_orig?: number;
  readonly notes?: readonly Abc2svgModelNote[];
  readonly a_gch?: readonly Abc2svgChordText[];
  readonly a_dd?: readonly { readonly name: string }[];
  /** One entry per lyric line, sparse. */
  readonly a_ly?: readonly (Abc2svgSyllable | undefined)[];
  readonly tp?: readonly Abc2svgTuplet[];
  /** Set on the last symbol of a tuplet. */
  readonly tpe?: number;
  readonly sls?: readonly Abc2svgSlur[];
  /** The grace notes in front of a note: the first grace symbol, the next ones through `next`. */
  readonly extra?: Abc2svgModelSymbol;
  /** An acciaccatura (`{/g}`), on the grace symbol. */
  readonly sappo?: boolean;
  readonly invis?: boolean;
  /** A full-measure rest written `Z` (or `X`). */
  readonly fmr?: number;
  /** Bars a multi-bar rest stands for. */
  readonly nmeas?: number;
  /** The first symbol of a source line of music. */
  readonly soln?: boolean;
  readonly bar_type?: string;
  /** An ending's number, on the bar that opens it. */
  readonly text?: string;
  readonly rbstart?: number;
  readonly rbstop?: number;
  readonly k_sf?: number;
  readonly k_mode?: number;
  readonly k_a_acc?: readonly { readonly pit: number; readonly acc: number | readonly number[] }[];
  readonly k_none?: boolean;
  readonly k_bagpipe?: string;
  readonly k_drum?: boolean;
  readonly a_meter?: readonly { readonly top: string; readonly bot?: string }[];
  readonly clef_type?: string;
  readonly clef_line?: number;
  readonly clef_octave?: number;
  readonly tempo?: number;
  readonly tempo_notes?: readonly number[];
  /** A block's kind ("midiprog" for a `%%MIDI program` in the body, or for each voice in the header). */
  readonly subtype?: string;
  /** The program of a "midiprog" block. */
  readonly instr?: number;
  /** A `P:` written in the body, attached to the symbol after it. */
  readonly part?: Abc2svgModelSymbol;
  readonly ts_next?: Abc2svgModelSymbol;
  readonly next?: Abc2svgModelSymbol;
}

/** A voice of abc2svg's voice table, as far as the model reads it. */
export interface Abc2svgModelVoice {
  readonly id: string;
  readonly nm?: string;
  readonly snm?: string;
  /** The staff the voice is drawn on. */
  readonly st?: number;
  /** `octave=`, in octaves. */
  readonly octave?: number;
  /** `%%MIDI program`, when the MIDI module read one. */
  readonly instr?: number;
  readonly sym?: Abc2svgModelSymbol;
  readonly key?: Abc2svgModelSymbol;
  readonly ckey?: Abc2svgModelSymbol;
  readonly meter?: Abc2svgModelSymbol;
  readonly clef?: Abc2svgModelSymbol;
  /** The overlay voice (`&`) this voice continues in. */
  readonly voice_down?: Abc2svgModelVoice;
}

/** A tune's info fields, by letter, several lines joined by "\n". */
export type Abc2svgInfo = Readonly<Record<string, string | undefined>>;

export interface Abc2svgInstance {
  /** Parses and draws `text` from `start` to `end` (the whole text when absent); offsets stay file-wide. */
  tosvg: (name: string, text: string, start?: number, end?: number) => void;
  /** Appends raw markup to the SVG being written. Only valid inside a hook. */
  out_svg: (markup: string) => void;
  /** Appends the drawing coordinates of (x, y), joined by `separator`. Only valid inside a hook. */
  out_sxsy: (x: number, separator: string, y: number) => void;
  /** A height in the current scale. Only valid inside a hook. */
  sh: (h: number) => number;
  /** Sets a format parameter as a `%%name value` line in a file header does, before the text is read. */
  set_format: (name: string, value: string) => void;
  /** The play data of every tune this instance has read, in order. */
  readonly tunes?: readonly Abc2svgTune[];
}

/**
 * One tune's play data as abc2svg keeps it (`Abc.tunes`): its first symbol in time, its voice table, its info fields
 * and its format. Handed as is to the sound module (`ToAudio().add(first, voices, format)`).
 */
export type Abc2svgTune = readonly [first: unknown, voices: unknown, info: unknown, format: unknown];

/** A font of abc2svg's format, as `cfmt()` holds it. */
export interface Abc2svgFont {
  readonly name: string;
  readonly size: number;
  readonly weight?: number | string;
  readonly style?: string;
}

/** What a tune's heading reads and sets (titleHeading.ts); valid only while abc2svg writes that heading. */
export interface Abc2svgHeadingInstance extends Abc2svgInstance {
  /** The tune's format: abc2svg's own copy for this tune. */
  cfmt: () => {
    titleformat?: string;
    readonly titlefont: Abc2svgFont;
    readonly composerfont: Abc2svgFont;
    /** The header fields drawn (`%%writefields`), by letter. */
    readonly writefields?: string;
    readonly infoline?: boolean | number;
  };
  info: () => Abc2svgInfo;
  get_font: (name: string) => Abc2svgFont;
  set_font: (font: Abc2svgFont) => void;
  /** A text as abc2svg draws it, with its width and height in the current font. */
  str2svg: (text: string) => { readonly wh: readonly [number, number] };
  /** The width of the staff, in drawing units. */
  get_lwidth: () => number;
  /** Writes the tune's heading; a module (tunhd) may wrap it. */
  tunhd: (...args: unknown[]) => unknown;
}

/** The global `abc2svg-1.js` defines; only the members the adapter uses. */
export interface Abc2svgGlobal {
  /** Hooks abc2svg runs on each instance at its first `tosvg`, in the order they were registered: the modules' own. */
  mhooks?: Record<string, (abc: Abc2svgInstance) => void>;
  Abc: new (user: Abc2svgUser) => Abc2svgInstance;
  /**
   * Every font any drawing used, shared by all `Abc` instances: a font's
   * index here is its class name (`f12`). abc2svg only ever appends to it.
   */
  font_tb: unknown[];
  /** Font descriptions to their index in `font_tb`, shared the same way. */
  font_st: Record<string, number>;
  version: string;
  vdate: string;
  loadjs?: (file: string, relay: () => void, onerror?: (file: string) => void) => void;
  modules: {
    /** Loads the modules `text`'s %% directives need; true when none was missing, else `relay` runs once they are. */
    load: (text: string, relay: () => void, errmsg: (message: string) => void) => boolean;
    /** How many module scripts are requested and not yet run. */
    readonly nreq: number;
  };
}
