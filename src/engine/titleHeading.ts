import type { Abc2svgFont, Abc2svgGlobal, Abc2svgHeadingInstance, Abc2svgInfo, Abc2svgInstance } from "./types.js";

/**
 * The tune's heading as AbcMusicStudio lays it out: the title, centred and shrunk to the staff's width when it is wider (abc2svg never wraps a title, so a
 * long one ran off both sides on a phone); under it one line, the rhythm, origin and area on the left ("Jig · Ireland")
 * and the composers on the right ("Trad."), in place of abc2svg's stack on the right ("Trad. (Ireland)", then "Jig").
 *
 * Drawn through abc2svg's tunhd module (`%%titleformat`), whose format is built per tune from the fields that tune
 * has, when abc2svg is about to write its heading. Layout only: nothing is written into the ABC, a score's own
 * `%%titleformat` (or a print template's) still wins, and without the tunhd module the title is still fitted.
 */

/** The smallest a fitted title gets, in drawing units: below it, a very long title is clipped rather than unreadable. */
export const TITLE_MIN_SIZE = 16;

/** The heading's text faces: Bonum ("Bookman-Light", src/app.css), as every saved score's composer line names it. */
export const HEADING_FONTS = {
  infofont: "Bookman-Light italic 13",
  subtitlefont: "Bookman-Light 16",
  partsfont: "Bookman-Light 15",
} as const;

/** The composer font every score written by the app carries (`ABC_DIRECTIVES`); drawn italic in the heading's line. */
const APP_COMPOSER_FONT = { name: "Bookman", size: 12 } as const;
const HEADING_COMPOSER_FONT = "Bookman-Light italic 13";

const linesOf = (field: string | undefined): readonly string[] =>
  (field ?? "").split("\n").filter((line) => line.trim() !== "");

/** What the score lets the heading show: `%%writefields`' letters, and `%%infoline` for the rhythm and the area. */
export interface HeadingFields {
  readonly fields: string;
  readonly infoLine: boolean;
}

const ALL_FIELDS: HeadingFields = { fields: "TCOPRA", infoLine: true };

/**
 * abcm2ps's `%%titleformat` for a tune with these fields: one `T0` per title line (the first in the title font, the
 * others as subtitles), then the line "rhythm · origin · area" on the left with one composer per `C:` line stacked on
 * the right, then the parts on the left. A field the tune lacks leaves no separator behind.
 */
export function headingFormat(info: Abc2svgInfo, shown: HeadingFields = ALL_FIELDS): string {
  const has = (field: string): boolean => shown.fields.includes(field) && linesOf(info[field]).length > 0;
  const titles = has("T") ? linesOf(info.T).map(() => "T0") : [];
  const left = (["R", "O", "A"] as const)
    .filter((field) => (field === "O" || shown.infoLine) && has(field))
    .map((field) => `$${field}`);
  const right = has("C") ? linesOf(info.C).map(() => '>"$C"') : [];
  const facts = [...(left.length > 0 ? [`<"${left.join(" · ")}"`] : []), ...right].join(" ");
  return [titles.join(", "), facts, has("P") ? "P-1" : ""].filter((part) => part !== "").join(", ");
}

/** The title size that makes a title `width` wide at `size` fit `room`, never under `TITLE_MIN_SIZE`; null when it fits. */
export function fittedTitleSize(width: number, size: number, room: number): number | null {
  if (width <= room || width <= 0) return null;
  return Math.max(TITLE_MIN_SIZE, Math.floor((size * room) / width));
}

const isAppComposerFont = (font: Abc2svgFont): boolean =>
  font.name === APP_COMPOSER_FONT.name && font.size === APP_COMPOSER_FONT.size && !font.style;

/** Lays out the tune about to get its heading. abc2svg gives each tune its own copy of the format, so nothing leaks. */
function layOut(abc: Abc2svgHeadingInstance, ownFormat: boolean): void {
  const format = abc.cfmt();
  const info = abc.info();
  if (!ownFormat && !format.titleformat) {
    // abc2svg's own heading draws R: and A: only with %%infoline, and each field only when %%writefields lists it.
    format.titleformat = headingFormat(info, {
      fields: `${format.writefields ?? ""}RA`,
      infoLine: Boolean(format.infoline),
    });
    if (isAppComposerFont(format.composerfont)) abc.set_format("composerfont", HEADING_COMPOSER_FONT);
  }
  const title = linesOf(info.T)[0];
  if (!title) return;
  abc.set_font(abc.get_font("title"));
  const size = fittedTitleSize(abc.str2svg(title).wh[0], format.titlefont.size, abc.get_lwidth());
  if (size !== null) abc.set_format("titlefont", `* ${size}`);
}

/** The instances to lay out, and whether their score names its own `%%titleformat`. */
const headed = new WeakMap<object, boolean>();

/**
 * Lays out `abc`'s headings. Call before its first `tosvg`: abc2svg runs the modules' hooks there, in the order they
 * were registered, and this one must wrap the heading from outside the tunhd module's, so it is registered last.
 */
export function layOutHeadings(engine: Abc2svgGlobal, abc: Abc2svgInstance, ownFormat: boolean): void {
  headed.set(abc, ownFormat);
  const { appHeading: _earlier, ...others } = engine.mhooks ?? {};
  engine.mhooks = {
    ...others,
    appHeading: (instance) => {
      const ownFormat = headed.get(instance);
      if (ownFormat === undefined) return;
      const heading = instance as Abc2svgHeadingInstance;
      const inner = heading.tunhd;
      heading.tunhd = (...args: unknown[]) => {
        layOut(heading, ownFormat);
        return inner.apply(heading, args);
      };
    },
  };
}
