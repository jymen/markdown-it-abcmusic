/** The abc2svg release shipped in `vendor/abc2svg/`. */
export const ABC2SVG_VERSION = "1.23.7";

/** The only file names abc2svg may load: a vendored module (`MIDI-1.js`, `grid2-1.js`), no path. */
export const ABC2SVG_MODULE = /^[A-Za-z0-9]+-1\.js$/;

/** The directive that makes abc2svg load its tunhd module, which lays out the tune heading (titleHeading.ts). */
export const HEADING_MODULE_DIRECTIVE = "%%titleformat";
