# markdown-it-abcmusic

## 1.0.0 (2026-12-28)

The first stable release, published under the npm dist-tag `latest` together
with AbcMusicStudio v0.5. The same code as 1.0.0-rc.1: `npm install
markdown-it-abcmusic` now gives 1.x instead of 0.0.x.

## 1.0.0-rc.1 (2026-12-27)

The release candidate of 1.0, published under the npm dist-tag `next`: the
alphas below, which were never published, plus the publish script
(`tools/npm-publish.sh`).

## 1.0.0-alpha.3 (unreleased)

### Added

- **Live mode** (`live: true`, off by default, browser only): an "Edit" button
  under each block (and a click on the drawing) opens its ABC in a labelled
  text box; the music is redrawn as the reader types, the failed block shown
  while it does not draw. "Reset" brings the original back; nothing is saved.
  The "Open in AbcMusicStudio" link follows the edit. The script guard and the
  SVG cleaning apply to the typed text.
- **Play** (`play: true`, off by default, browser only): a "Play"/"Stop" button
  under each drawn block, through abc2svg's own player (`snd-1.js`) and its
  default sound font (`Scc1t2`), both loaded at the first press; the notes
  light as they sound; one block plays at a time. Only the instruments of
  traditional music are shipped (23 General MIDI programs, 0.5 MB instead of
  5 MB); a voice plays the flute unless its score names another, and a program
  not shipped (piano, organ…) plays the flute too.
- README "Third-party material": abc2svg (LGPL), the SoundFont parser (MIT)
  and the Scc1t2 sound font (HammerSound, no stated licence, redistributed
  unchanged with its credit), none covered by the package's MIT licence. With `play`, the drawing
  carries an invisible box per note and rest (`rect.abc-music__note`).
- `activate(root?, { abc2svgUrl? })` in the browser entry, for HTML rendered in
  Node; `drawPending` activates what it draws. The behaviour code (2 kB gzip)
  and the player glue (1.5 kB) are separate chunks, loaded on demand.
- Both options write the same static markup in Node and in the browser: the
  block wrapped in `div.abc-music-block` with `data-abc-music-abc`,
  `data-abc-music-options` and hidden buttons. No script, no event attribute.
- Words in English and French (`lang`): Play, Stop, Edit, Reset, the text box's
  label and hint, the status messages.
- `vendor/abc2svg/snd-1.js` (abc2svg 1.23.7, built from its tagged source by
  its own build rule, `tools/abc2svg/build-module.mjs`) and
  `vendor/abc2svg/Scc1t2/` (129 instrument files), with their checksums in
  `SHA256SUMS` and notes in `NOTICE`.
- `abc-music.css` holds the live and Play rules after the failed block's.

### Changed

- Nothing when both options are off: the HTML is byte for byte alpha.2's.
- The package grows to about 4 MB packed (the sound font, 5 MB unpacked); a
  page fetches only the instruments it plays.

## 1.0.0-alpha.2 (unreleased)

### Changed

- **A block abc2svg cannot draw** now shows a heading ("This music could not
  be drawn"), its ABC coloured as AbcMusicStudio's editor colours it, with
  numbered lines, and every abc2svg message (not only the first) under a label,
  each with its line and column. The lines and columns are counted in the
  block's own ABC: the directives the package adds before drawing, an added
  `X:` line and the `transpose` line are no longer counted, and abc2svg's
  `abc2svg:14:1 Error:` prefix is taken off. The lines and columns pointed at
  are marked in the source. Markup: `abc-music__heading`,
  `abc-music__source` (the `<pre>`), `abc-music__line`,
  `abc-music__line--flagged`, `abc-music__at`, `abc-music__messages-label`,
  `abc-music__messages`, `abc-music__message` (now an `<li>`),
  `abc-music__place`, and `abc-tok-<kind>` per token. Every character is
  escaped. Blocks that draw are unchanged, byte for byte.
- The heading, the label and "Line … column …" follow `lang` (English,
  French).
- `drawAbcBlock` gives a failed block's messages as `AbcBlockMessage`
  (`{ message, line, column }`, 1-based, null where there is no place) in
  place of abc2svg's raw `Abc2svgMessage` (0-based, in the text abc2svg read),
  which is no longer exported. An unknown decoration, which abc2svg reports with
  no place, is placed on its `!`.

### Added

- The failed block's stylesheet, in the block (`<style>`) and published as
  `markdown-it-abcmusic/abc-music.css` (exported as `FAILED_BLOCK_CSS`):
  `:where()` selectors, so the page's rules win, and one custom property per
  colour (`--abc-tok-note`…, `--abc-music-flagged`, `--abc-music-at`,
  `--abc-music-line-number`) whose fallback is the editor's colour, light or
  dark by `light-dark()` (the page's `color-scheme`).
- AbcMusicStudio's ABC token reader, as `markdown-it-abcmusic/abc-tokens`
  (`readAbcTokens`, `ABC_START_CONTEXT`, `ABC_BODY_CONTEXT`, `AbcTokenKind`…),
  and `colouredAbcHtml(abc, messages?)`.
- The demo shows two failed blocks, in English and in French.

## 1.0.0-alpha.1 (unreleased)

### Added

- **The browser.** The same default export works in a page (export condition
  `browser`, or `markdown-it-abcmusic/browser`). abc2svg's unmodified files are
  loaded once, on demand, as separate scripts; blocks rendered before they
  arrive are placeholders drawn by `drawPending(root)`. Also `loadAbc2svg()`
  and `isAbc2svgLoaded()`. Option `abc2svgUrl` for the files' folder.
- Options `scale`, `fonts` (`text`, `chords`, `title`, with fallback lists),
  `transpose` (abc2svg's `%%transpose`), `lang` (`"en"`, `"fr"`) and
  `openInApp`. Out-of-range values throw at `md.use`.
- An **"Open in AbcMusicStudio" link** under each drawn block, on by default:
  the tune in the fragment of `https://www.abcmusicstudio.org/learn#t=…`, or
  `/abc-check` for what `/learn` refuses. `openInAppUrl(abc, lang)`.
- `fonts.css`: local aliases for the default text face.
- `npm run demo` (http://127.0.0.1:5199/).

### Changed

- `drawAbcBlock(abc, options?)` and `abcBlockHtml(abc, options?)` take the
  plugin's options object instead of a staff width.
- The font class names are computed with a built-in SHA-1 (same names as
  before), so Node and the browser share the code.
- Dev: Vitest 5, `@types/jsdom` 28; `npm audit` clean.

## 1.0.0-alpha.0 (unreleased)

A new major: the plugin is now the drawing AbcMusicStudio uses for its
markdown, taken out of the app. Not published yet.

### Breaking

- Drawn by **abc2svg 1.23.7** instead of abcjs. The size is kept; the SVG
  markup, spacing and fonts differ.
- Sets **no globals**: 0.0.x set Node's `window`, `document`, `HTMLElement`
  and `SVGElement` for the whole process.
- `VERSION` and `printVersion` are removed, and nothing is logged on `md.use`.
- abcjs is no longer a dependency. markdown-it is a peer dependency (14 or 15).
  Node 20 or later.

### Added

- `:::abc` after text on the same line (the text stays a paragraph), and a
  whole block on one line: `:::abc K:G GABc dedB| :::`.
- A tune with a `K:` line and no `X:` line is drawn.
- Script directives (`%%beginjs`, `%%loadjs`, `%%beginsvg`, …) are removed
  before drawing, and every SVG is cleaned with DOMPurify.
- A block that draws nothing shows its ABC and abc2svg's first message
  (`abc-music--error`) instead of throwing.
- Font classes named per block, so two blocks never restyle each other.
- AbcMusicStudio's fonts and a title face chosen from the tune's tradition.
- Option `staffWidth` (default 740).
- Exports `drawAbcBlock`, `abcBlockHtml`, `cleanSvg`, `abcBlockRule`,
  `withoutScriptDirectives` and others (see README).
- abc2svg ships unmodified in `vendor/abc2svg/` (LGPL-3.0-or-later) with its
  licence, a NOTICE and checksums.

## 0.0.2

### Patch Changes

- 0bc0233: initial release
