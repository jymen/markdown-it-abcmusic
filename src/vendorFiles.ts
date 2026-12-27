/**
 * The URL of every vendored abc2svg file, each written `new URL("../vendor/abc2svg/<file>", import.meta.url)` with a
 * literal path: the form Vite, webpack 5 and Parcel recognise, so a bundled page gets the files copied beside its
 * own and fetches each only when a block needs it. Without a bundler the paths resolve from `dist/` to the
 * package's `vendor/abc2svg/`. `test/browser.test.ts` checks the list against the folder.
 *
 * Written by hand from the folder; a new abc2svg release that adds or drops a module updates it.
 */
export const VENDOR_FILES: Readonly<Record<string, () => URL>> = {
  "MIDI-1.js": () => new URL("../vendor/abc2svg/MIDI-1.js", import.meta.url),
  "abc2svg-1.js": () => new URL("../vendor/abc2svg/abc2svg-1.js", import.meta.url),
  "ambitus-1.js": () => new URL("../vendor/abc2svg/ambitus-1.js", import.meta.url),
  "break-1.js": () => new URL("../vendor/abc2svg/break-1.js", import.meta.url),
  "capo-1.js": () => new URL("../vendor/abc2svg/capo-1.js", import.meta.url),
  "chordnames-1.js": () => new URL("../vendor/abc2svg/chordnames-1.js", import.meta.url),
  "clair-1.js": () => new URL("../vendor/abc2svg/clair-1.js", import.meta.url),
  "clip-1.js": () => new URL("../vendor/abc2svg/clip-1.js", import.meta.url),
  "combine-1.js": () => new URL("../vendor/abc2svg/combine-1.js", import.meta.url),
  "diag-1.js": () => new URL("../vendor/abc2svg/diag-1.js", import.meta.url),
  "equalbars-1.js": () => new URL("../vendor/abc2svg/equalbars-1.js", import.meta.url),
  "fit2box-1.js": () => new URL("../vendor/abc2svg/fit2box-1.js", import.meta.url),
  "gamelan-1.js": () => new URL("../vendor/abc2svg/gamelan-1.js", import.meta.url),
  "grid-1.js": () => new URL("../vendor/abc2svg/grid-1.js", import.meta.url),
  "grid2-1.js": () => new URL("../vendor/abc2svg/grid2-1.js", import.meta.url),
  "grid3-1.js": () => new URL("../vendor/abc2svg/grid3-1.js", import.meta.url),
  "jazzchord-1.js": () => new URL("../vendor/abc2svg/jazzchord-1.js", import.meta.url),
  "jianpu-1.js": () => new URL("../vendor/abc2svg/jianpu-1.js", import.meta.url),
  "mdnn-1.js": () => new URL("../vendor/abc2svg/mdnn-1.js", import.meta.url),
  "nns-1.js": () => new URL("../vendor/abc2svg/nns-1.js", import.meta.url),
  "page-1.js": () => new URL("../vendor/abc2svg/page-1.js", import.meta.url),
  "pedline-1.js": () => new URL("../vendor/abc2svg/pedline-1.js", import.meta.url),
  "perc-1.js": () => new URL("../vendor/abc2svg/perc-1.js", import.meta.url),
  "psvg-1.js": () => new URL("../vendor/abc2svg/psvg-1.js", import.meta.url),
  "roman-1.js": () => new URL("../vendor/abc2svg/roman-1.js", import.meta.url),
  "soloffs-1.js": () => new URL("../vendor/abc2svg/soloffs-1.js", import.meta.url),
  "sth-1.js": () => new URL("../vendor/abc2svg/sth-1.js", import.meta.url),
  "strtab-1.js": () => new URL("../vendor/abc2svg/strtab-1.js", import.meta.url),
  "swing-1.js": () => new URL("../vendor/abc2svg/swing-1.js", import.meta.url),
  "temper-1.js": () => new URL("../vendor/abc2svg/temper-1.js", import.meta.url),
  "tropt-1.js": () => new URL("../vendor/abc2svg/tropt-1.js", import.meta.url),
  "tunhd-1.js": () => new URL("../vendor/abc2svg/tunhd-1.js", import.meta.url),
};
