import { ABC_CHORD_FONT_FAMILY, ABC_TEXT_FONT_FAMILY, type BlockFonts, DEFAULT_FONTS } from "./abcDirectives.js";

/** A font family, or a list of families tried in order (`["Satisfy", "cursive"]`). */
export type FontFamily = string | readonly string[];

/** The faces a block is drawn with. Each is optional; an absent one keeps AbcMusicStudio's. */
export interface AbcMusicFonts {
  /** Words, history, vocals and composer. Default `"Bookman-Light"` (AbcMusicStudio's name for TeX Gyre Bonum). */
  readonly text?: FontFamily;
  /** Chord symbols and annotations. Default `"Satisfy"`. */
  readonly chords?: FontFamily;
  /** Titles. Default: a face chosen from the tune's tradition (Almendra, Lora, Rye, Spectral or Cinzel). */
  readonly title?: FontFamily;
}

/** The languages of the package's own few words (the link, the messages it writes itself). */
export type AbcMusicLang = "en" | "fr";

/** Options of `markdownItAbcMusic`, the same in Node and in the browser. Every one is optional. */
export interface MarkdownItAbcMusicOptions {
  /** The staff width the music is laid out at, in abcjs's units (the size 0.0.x drew at). Default 740. */
  readonly staffWidth?: number;
  /**
   * Size of the music, 1 being the default: notes, staves and text grow by this factor inside the same width, so
   * fewer bars fit on a line. Passed to abc2svg as its `%%scale`. Between 0.25 and 4.
   */
  readonly scale?: number;
  /** Faces for the text, the chord symbols and the titles. */
  readonly fonts?: AbcMusicFonts;
  /**
   * Transposition in semitones (an integer, -36 to 36), done by abc2svg itself (`%%transpose`): notes, key signature
   * and chord symbols move together, the ABC is not rewritten. A block's own `%%transpose` adds to it.
   */
  readonly transpose?: number;
  /** Language of the package's own words (the link, a failed block's heading and messages): `"en"` (default) or `"fr"`. */
  readonly lang?: AbcMusicLang;
  /**
   * An "Open in AbcMusicStudio" link under each drawn block (default true), which opens the tune on
   * www.abcmusicstudio.org. `false` removes it.
   */
  readonly openInApp?: boolean;
  /**
   * Browser only: the folder abc2svg's files are fetched from, ending in `/` (`https://cdn.example/abc2svg/`). Default:
   * the package's own `vendor/abc2svg/`, as the bundler or the page's import map resolves it. Ignored in Node.
   */
  readonly abc2svgUrl?: string;
  /**
   * Live mode, browser only (default false): an "Edit" button under each block, and a click on the drawing, open its
   * ABC in a text box, and the music is redrawn as the reader types. Edits stay in the page; "Reset" brings the
   * original back. In Node the block is written with its (hidden) buttons for the browser to activate.
   */
  readonly live?: boolean;
  /**
   * A "Play" button under each drawn block, browser only (default false): abc2svg's own player (`snd-1.js`) and its
   * default sound font, both loaded the first time Play is pressed. The notes are lit as they sound.
   */
  readonly play?: boolean;
}

/** Every option with its value settled. */
export interface ResolvedOptions {
  readonly staffWidth: number;
  readonly scale: number;
  readonly fonts: BlockFonts;
  readonly transpose: number;
  readonly lang: AbcMusicLang;
  readonly openInApp: boolean;
  readonly abc2svgUrl: string | null;
  readonly live: boolean;
  readonly play: boolean;
}

/** abcjs's default staff width, which markdown-it-abcmusic 0.0.x drew at. */
export const DEFAULT_STAFF_WIDTH = 740;

/** The generic families CSS knows, written without quotes. */
const GENERIC_FAMILY = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace)$/;
/** What a family name may hold: letters, digits, spaces, `-`, `_`, `.`. Nothing that ends a directive line or that the script guard refuses in a font directive (`'`). */
const FAMILY_NAME = /^[\p{L}\p{N} ._-]{1,100}$/u;
/** A font spec given as one string: names as above, quotes and commas between them. */
const FONT_SPEC = /^[\p{L}\p{N} ._",-]{1,300}$/u;

/** One family as abc2svg writes it into CSS: a name holding a space quoted, a generic family bare. */
function familyName(name: string): string {
  const trimmed = name.trim();
  if (!FAMILY_NAME.test(trimmed)) {
    throw new TypeError(`markdown-it-abcmusic: font family ${JSON.stringify(name)} is not a plain family name`);
  }
  return trimmed.includes(" ") && !GENERIC_FAMILY.test(trimmed) ? `"${trimmed}"` : trimmed;
}

/** A `FontFamily` as the font spec the directives carry. */
export function fontSpec(family: FontFamily): string {
  if (typeof family !== "string") {
    if (family.length === 0) {
      throw new TypeError("markdown-it-abcmusic: a font list needs at least one family");
    }
    return family.map(familyName).join(",");
  }
  const spec = family.trim();
  if (!FONT_SPEC.test(spec)) {
    throw new TypeError(`markdown-it-abcmusic: font ${JSON.stringify(family)} is not a plain font name`);
  }
  return spec;
}

function numberIn(name: string, value: number | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`markdown-it-abcmusic: ${name} must be a number from ${min} to ${max}`);
  }
  return value;
}

/** The options with every default filled in; a value out of range throws, at `md.use`, not while rendering. */
export function resolveOptions(options: MarkdownItAbcMusicOptions = {}): ResolvedOptions {
  const transpose = numberIn("transpose", options.transpose, 0, -36, 36);
  if (!Number.isInteger(transpose)) {
    throw new RangeError("markdown-it-abcmusic: transpose must be a whole number of semitones");
  }
  if (options.lang !== undefined && options.lang !== "en" && options.lang !== "fr") {
    throw new RangeError('markdown-it-abcmusic: lang must be "en" or "fr"');
  }
  for (const name of ["openInApp", "live", "play"] as const) {
    if (options[name] !== undefined && typeof options[name] !== "boolean") {
      throw new TypeError(`markdown-it-abcmusic: ${name} must be true or false`);
    }
  }
  const fonts = options.fonts ?? {};
  return {
    staffWidth: numberIn("staffWidth", options.staffWidth, DEFAULT_STAFF_WIDTH, 50, 10000),
    scale: numberIn("scale", options.scale, 1, 0.25, 4),
    fonts: {
      text: fonts.text === undefined ? ABC_TEXT_FONT_FAMILY : fontSpec(fonts.text),
      chords: fonts.chords === undefined ? ABC_CHORD_FONT_FAMILY : fontSpec(fonts.chords),
      title: fonts.title === undefined ? DEFAULT_FONTS.title : fontSpec(fonts.title),
    },
    transpose,
    lang: options.lang ?? "en",
    openInApp: options.openInApp ?? true,
    abc2svgUrl: options.abc2svgUrl ?? null,
    live: options.live ?? false,
    play: options.play ?? false,
  };
}

/** The package's own words, per language. */
export const WORDS = {
  en: {
    nothingToDraw: "nothing to draw",
    openInApp: "Open in AbcMusicStudio",
    notLoaded: "abc2svg could not be loaded",
    drawing: "Drawing the music…",
    failedHeading: "This music could not be drawn",
    messages: "Messages from abc2svg",
    line: "Line",
    column: "column",
    controls: "Music",
    play: "Play",
    stop: "Stop",
    loading: "Loading the sound…",
    edit: "Edit",
    reset: "Reset",
    abcLabel: "ABC of this music",
    editHint: "The music is redrawn as you type. Changes stay on this page; Reset brings the original back.",
    noSound: "Sound is not available in this browser",
    soundFailed: "The music could not be played",
    redrawn: "The music is drawn again",
  },
  fr: {
    nothingToDraw: "aucune musique à dessiner",
    openInApp: "Ouvrir dans AbcMusicStudio",
    notLoaded: "abc2svg n'a pas pu être chargé",
    drawing: "Dessin de la partition…",
    failedHeading: "Cette musique n'a pas pu être dessinée",
    messages: "Messages d'abc2svg",
    line: "Ligne",
    column: "colonne",
    controls: "Musique",
    play: "Écouter",
    stop: "Arrêter",
    loading: "Chargement du son…",
    edit: "Modifier",
    reset: "Rétablir",
    abcLabel: "ABC de cette musique",
    editHint:
      "La musique est redessinée pendant la saisie. Les modifications restent sur cette page ; Rétablir revient à l'original.",
    noSound: "Le son n'est pas disponible dans ce navigateur",
    soundFailed: "La musique n'a pas pu être jouée",
    redrawn: "La musique est de nouveau dessinée",
  },
} as const satisfies Record<AbcMusicLang, Record<string, string>>;
