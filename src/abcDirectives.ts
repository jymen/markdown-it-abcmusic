/**
 * The fonts and directives AbcMusicStudio writes at the head of every score (its `src/utils/analyzer/abcupdater.ts`;
 * the same values and the same rules), so a markdown block is drawn with the same title, text and chord faces as the
 * app's score view. The page supplies the faces: `Bookman-Light` (the app gives that name to TeX Gyre Bonum),
 * `Satisfy` for chords, and the family's title face; a page without them draws in the browser's fallback fonts.
 */

/** Chord symbol font family. */
export const ABC_CHORD_FONT_FAMILY = "Satisfy";
/** Default title font (unknown and world tunes). Family-specific fonts are set by `applyTitleFontForFamily`. */
export const ABC_TITLE_FONT_FAMILY = "Cinzel";
/**
 * The text font the directives name for words, history, vocals and composer. No web font is called this: the app
 * gives the name to TeX Gyre Bonum, the free Bookman clone, through `@font-face`.
 */
export const ABC_TEXT_FONT_FAMILY = "Bookman-Light";

/** Tune family to title font: the full font spec (face name and an optional weight keyword). */
export const TITLE_FONT_BY_FAMILY: Readonly<Record<string, string>> = {
  irish: "Almendra bold",
  scottish: "Almendra bold",
  breton: "Lora bold",
  canadian: "Lora bold",
  american: "Rye",
  cajun: "Cinzel",
  english: "Spectral",
  world: "Cinzel",
  unknown: "Cinzel",
};

const STYLE_KEYWORD = /\b(bold|italic|underline)\b/gi;
const SPACES = /\s+/g;

/** Strips weight and style keywords from a font spec to get the bare face name. */
export function abcFontSpecToFace(spec: string): string {
  return spec.replace(STYLE_KEYWORD, "").replace(SPACES, " ").trim();
}

/** The title faces the app manages; any other is the score's own choice and is left alone. */
const MANAGED_TITLE_FACES = new Set<string>([
  ...Object.values(TITLE_FONT_BY_FAMILY).map(abcFontSpecToFace),
  // Earlier values, still in saved scores.
  "Uncial Antiqua",
  "Playfair Display",
  "IM Fell English",
]);

const TITLE_FONT_LINE = /^%%titlefont\s+(.+?)\s+(\d+)\s*$/m;
const TITLE_FONT_PARTS = /^(%%titlefont\s+).+?(\s+\d+\s*)$/m;

/** The `%%titlefont` line set to the tune family's face, unless the score chose a face of its own. */
export function applyTitleFontForFamily(abc: string, familyId: string): string {
  const wantedSpec = TITLE_FONT_BY_FAMILY[familyId] ?? ABC_TITLE_FONT_FAMILY;
  const m = abc.match(TITLE_FONT_LINE);
  if (!m?.[1]) {
    return abc;
  }
  if (!MANAGED_TITLE_FACES.has(abcFontSpecToFace(m[1]))) {
    return abc;
  }
  if (m[1].trim() === wantedSpec) {
    return abc;
  }
  return abc.replace(TITLE_FONT_PARTS, (_, pre: string, suf: string) => `${pre}${wantedSpec}${suf}`);
}

const SENTINEL_BEGIN = "% Default header template begins";
const SENTINEL_END = "% Default header template ends";

/**
 * The faces a block's directives name, as abc2svg font specs (a family, or a comma list of families with names that
 * hold a space quoted, optionally followed by `bold`/`italic`). `title` null: the face of the tune's tradition.
 */
export interface BlockFonts {
  readonly text: string;
  readonly chords: string;
  readonly title: string | null;
}

/** The app's faces: `Bookman-Light` text, `Satisfy` chords, a title face per tradition. */
export const DEFAULT_FONTS: BlockFonts = {
  text: ABC_TEXT_FONT_FAMILY,
  chords: ABC_CHORD_FONT_FAMILY,
  title: null,
};

/** The directive block the app writes at the head of a score, with `fonts`' faces. */
export function abcDirectivesFor(fonts: BlockFonts): string {
  return `${SENTINEL_BEGIN}
% can be changed in preferences
%%vocalfont ${fonts.text} 12
%%historyfont ${fonts.text} 10
%%wordsfont ${fonts.text} 14
%%composerfont ${fonts.text} 12
%%titlefont ${fonts.title ?? ABC_TITLE_FONT_FAMILY} 26
%%gchordfont ${fonts.chords} 14
%%annotationfont ${fonts.chords} 14
${SENTINEL_END}`;
}

export const ABC_DIRECTIVES = abcDirectivesFor(DEFAULT_FONTS);

const RETIRED_TITLE_FONT = /^%%titlefont\s+.*(?:Luminari|Grenze).*$/gim;
const DIRECTIVE_KEY = /^(%%\w+)/;

/** `count` whole lines inserted in front of line `at` (0-based) of a text. */
export interface LineInsertion {
  readonly at: number;
  readonly count: number;
}

const lineCount = (text: string): number => text.split("\n").length;
const lineOf = (text: string, offset: number): number => lineCount(text.slice(0, offset)) - 1;

/**
 * `abc` with every directive of `ABC_DIRECTIVES` present: the whole block in front when the text has none of it,
 * else each missing line after the block's end.
 */
export function ensureAbcDirectives(given: string, directives: string = ABC_DIRECTIVES): string {
  return ensureAbcDirectivesLines(given, directives).text;
}

/** `ensureAbcDirectives`, with the lines it inserted (a retired title font is replaced on its own line). */
export function ensureAbcDirectivesLines(
  given: string,
  directives: string = ABC_DIRECTIVES,
): { readonly text: string; readonly inserted: LineInsertion | null } {
  if (!given) {
    return { text: given, inserted: null };
  }
  const abc = given.replace(RETIRED_TITLE_FONT, `%%titlefont ${ABC_TITLE_FONT_FAMILY} 26`);
  if (!abc.includes(SENTINEL_BEGIN)) {
    return { text: `${directives}\n${abc}`, inserted: { at: 0, count: lineCount(directives) } };
  }
  const missing = directives
    .split("\n")
    .filter((line) => line.startsWith("%%"))
    .filter((line) => {
      const key = line.match(DIRECTIVE_KEY)?.[1];
      return key ? !new RegExp(`^${key}`, "m").test(abc) : false;
    });
  if (missing.length === 0) {
    return { text: abc, inserted: null };
  }
  const sentinelIdx = abc.indexOf(SENTINEL_END);
  let insertAt = 0;
  if (sentinelIdx !== -1) {
    const nlAfter = abc.indexOf("\n", sentinelIdx);
    insertAt = nlAfter !== -1 ? nlAfter + 1 : sentinelIdx + SENTINEL_END.length;
  }
  return {
    text: `${abc.slice(0, insertAt)}${missing.join("\n")}\n${abc.slice(insertAt)}`,
    // At the very end of a text whose last line is the sentinel, the first missing line joins it.
    inserted: { at: lineOf(abc, insertAt), count: missing.length },
  };
}
