/**
 * The instruments the package ships from abc2svg's `Scc1t2` sound font: the General MIDI programs of traditional
 * music, not the whole bank (5 MB, most of it piano, organ, synthesizers and the drum kit). `vendor/abc2svg/Scc1t2/`
 * holds exactly these files; `test/tradInstruments.test.ts` checks it.
 */
export const TRAD_PROGRAMS: Readonly<Record<number, string>> = {
  15: "hammered dulcimer",
  21: "accordion",
  22: "harmonica",
  23: "bandoneon",
  24: "nylon guitar",
  25: "steel guitar",
  32: "acoustic bass",
  33: "bass",
  40: "violin",
  41: "viola",
  42: "cello",
  46: "harp",
  68: "oboe (bombarde)",
  71: "clarinet",
  72: "piccolo",
  73: "flute",
  74: "recorder",
  75: "pan flute",
  78: "whistle",
  105: "banjo",
  109: "bagpipe",
  110: "fiddle",
  111: "shanai",
};

/** What a voice plays when its music names no instrument, or one the package does not ship: the flute (owner's choice, for Irish wooden flute; General MIDI has no other). */
export const DEFAULT_PROGRAM = 73;

/** The line put before a block's text when it plays, so a voice with no `%%MIDI program` of its own gets the default. */
export const DEFAULT_PROGRAM_LINE = `%%MIDI program ${DEFAULT_PROGRAM}\n`;

/** The program a voice really plays: its own when shipped, the default otherwise. */
export const shippedProgram = (program: number): number => (program in TRAD_PROGRAMS ? program : DEFAULT_PROGRAM);

interface PlaySymbol {
  subtype?: string;
  instr?: number;
  ts_prev?: PlaySymbol;
  ts_next?: PlaySymbol;
}

/**
 * Moves every instrument change of a tune's play data (`%%MIDI program`, `%%MIDI voice … instr=`) that names a program
 * the package does not ship onto the default, so the player never asks for a missing file and every voice sounds.
 * The tune is the one abc2svg just read for this Play, so nothing else sees the change.
 */
export function useShippedPrograms(first: unknown): void {
  let symbol = first as PlaySymbol | undefined;
  while (symbol?.ts_prev) {
    symbol = symbol.ts_prev;
  }
  for (; symbol; symbol = symbol.ts_next) {
    if (symbol.subtype === "midiprog" && typeof symbol.instr === "number" && symbol.instr < 128) {
      symbol.instr = shippedProgram(symbol.instr);
    }
  }
}
