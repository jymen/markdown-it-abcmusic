/**
 * The URLs of abc2svg's player (`snd-1.js`) and of its default sound font (`Scc1t2/<instrument>.js`, one file per
 * General MIDI program, the traditional instruments of `tradInstruments.ts` only), each a literal `new URL(…, import.meta.url)` like `vendorFiles.ts`, so a
 * bundler copies them beside the page. Imported only by `sound.ts`, which the browser entry loads the first time Play
 * is pressed: a page without Play never names these files. Generated from the folder; `test/options.test.ts` checks
 * the list against it.
 */
export const SOUND_FILES: Readonly<Record<string, () => URL>> = {
  "snd-1.js": () => new URL("../vendor/abc2svg/snd-1.js", import.meta.url),
  "Scc1t2/15.js": () => new URL("../vendor/abc2svg/Scc1t2/15.js", import.meta.url),
  "Scc1t2/21.js": () => new URL("../vendor/abc2svg/Scc1t2/21.js", import.meta.url),
  "Scc1t2/22.js": () => new URL("../vendor/abc2svg/Scc1t2/22.js", import.meta.url),
  "Scc1t2/23.js": () => new URL("../vendor/abc2svg/Scc1t2/23.js", import.meta.url),
  "Scc1t2/24.js": () => new URL("../vendor/abc2svg/Scc1t2/24.js", import.meta.url),
  "Scc1t2/25.js": () => new URL("../vendor/abc2svg/Scc1t2/25.js", import.meta.url),
  "Scc1t2/32.js": () => new URL("../vendor/abc2svg/Scc1t2/32.js", import.meta.url),
  "Scc1t2/33.js": () => new URL("../vendor/abc2svg/Scc1t2/33.js", import.meta.url),
  "Scc1t2/40.js": () => new URL("../vendor/abc2svg/Scc1t2/40.js", import.meta.url),
  "Scc1t2/41.js": () => new URL("../vendor/abc2svg/Scc1t2/41.js", import.meta.url),
  "Scc1t2/42.js": () => new URL("../vendor/abc2svg/Scc1t2/42.js", import.meta.url),
  "Scc1t2/46.js": () => new URL("../vendor/abc2svg/Scc1t2/46.js", import.meta.url),
  "Scc1t2/68.js": () => new URL("../vendor/abc2svg/Scc1t2/68.js", import.meta.url),
  "Scc1t2/71.js": () => new URL("../vendor/abc2svg/Scc1t2/71.js", import.meta.url),
  "Scc1t2/72.js": () => new URL("../vendor/abc2svg/Scc1t2/72.js", import.meta.url),
  "Scc1t2/73.js": () => new URL("../vendor/abc2svg/Scc1t2/73.js", import.meta.url),
  "Scc1t2/74.js": () => new URL("../vendor/abc2svg/Scc1t2/74.js", import.meta.url),
  "Scc1t2/75.js": () => new URL("../vendor/abc2svg/Scc1t2/75.js", import.meta.url),
  "Scc1t2/78.js": () => new URL("../vendor/abc2svg/Scc1t2/78.js", import.meta.url),
  "Scc1t2/105.js": () => new URL("../vendor/abc2svg/Scc1t2/105.js", import.meta.url),
  "Scc1t2/109.js": () => new URL("../vendor/abc2svg/Scc1t2/109.js", import.meta.url),
  "Scc1t2/110.js": () => new URL("../vendor/abc2svg/Scc1t2/110.js", import.meta.url),
  "Scc1t2/111.js": () => new URL("../vendor/abc2svg/Scc1t2/111.js", import.meta.url),
};
