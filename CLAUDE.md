# CLAUDE.md

Guidance for Claude Code in this repository.

## What this is

`markdown-it-abcmusic`, a markdown-it plugin that draws `:::abc … :::` blocks
as SVG with **abc2svg**. Since 1.0 it is AbcMusicStudio's own markdown ABC
drawing taken out of the app (`../AbcMusicStudioSvelte`), with the same
output. The plan, its phases and the owner's decisions are in the app:
`docs/markdown-abc-package/overview.md`. Phases 1 (Node drawing), 2
(browser, options, link, demo), 3 (a failed block coloured, its messages
placed) and 4 (opt-in live mode and Play) are done; publishing follows.

0.0.x (abcjs inside jsdom, globals set on `globalThis`) is history; `main`
still holds it until `v1` is merged.

## Commands

```bash
npm test          # Vitest (test/**/*.test.ts)
npm run check     # tsc --noEmit over src and test
npm run lint      # Biome (recommended preset); npm run format to fix
npm run build     # tsc -p tsconfig.build.json → dist/ (JS + .d.ts, one file per module)
npm run ci        # all four
npm run demo      # build, then the demo page on http://127.0.0.1:5199/ (tools/demo/serve.mjs)
npm pack --dry-run
```

Never `npm version` or `npm publish` (PUBLISH.md): the owner publishes.

## Layout

| Path | Role |
|---|---|
| `src/index.ts` | Node entry: default export `markdownItAbcMusic(md, options?)`, public re-exports |
| `src/browser.ts` | browser entry (export condition `browser`): same default export, placeholders, `drawPending`, `activate` (imports `interactive.ts` on demand) |
| `src/browserEngine.ts` | abc2svg in the page: `<script>` loading, `loadAbc2svg`, the `loadjs` guard (vendored modules; the sound font once `sound.ts` registers it), `drawBlockHtml` |
| `src/interactiveMarkup.ts` | environment-free static markup of a `live`/`play` block (wrapper, data attributes, hidden buttons, `INTERACTIVE_CSS`) |
| `src/interactive.ts` | browser, loaded by `activate`: the Edit/Reset/Play buttons, the text box, the debounced redraw, the audio context made in the click |
| `src/sound.ts` | browser, loaded at the first Play: `snd-1.js`'s `ToAudio` + one `Audio5` (never `AbcPlay`: its MIDI path prompts), note lighting, one block at a time |
| `src/soundFiles.ts` | literal URLs of `snd-1.js` and the 23 `Scc1t2/<n>.js` files, generated from the folder; only `sound.ts` imports it (so bundles without Play never name them) |
| `src/options.ts` | the options, their validation and defaults (`resolveOptions`), the package's own words (EN, FR) |
| `src/plugin.ts` | the rule and renderer both entries install |
| `src/nodeRender.ts` | Node drawing: `nodeAbc2svg` + DOMPurify on a private jsdom window; `drawAbcBlock`, `abcBlockHtml`, `cleanSvg` |
| `src/openInApp.ts` | the "Open in AbcMusicStudio" address (`/learn#t=`, stored deflate, base64url) |
| `src/vendorFiles.ts` | one literal `new URL("../vendor/abc2svg/<file>", import.meta.url)` per vendored script (bundlers copy them); tested against the folder |
| `src/abcBlock.ts` | the markdown-it block rule (`abc_block` tokens), `oneLineAbc`, `abcBlockTune` (the text drawn: app fonts, `X:1` when missing, no top space) |
| `src/abcDirectives.ts` | the app's font directives and title font per tradition |
| `src/tuneFamily.ts` | the tradition read from R:/T:/C:/M:/origin fields, family only (the app's `StyleGuesser`) |
| `src/render.ts` | environment-free drawing and HTML: `blockText` (the text drawn and the lines it added), `drawBlockText` (a failed block's messages placed in the block's ABC), `blockHtml` (no node:*, no window) |
| `src/failedBlock.ts` | a failed block's HTML: the ABC coloured by token (`abc-tok-<kind>`), lines numbered and flagged, the messages, `FAILED_BLOCK_CSS` (the editor's colours, light and dark) |
| `src/abcTokens.ts` | the app's ABC token reader (`src/lib/codemirror/abcTokens.ts`), unchanged but formatted; exported as `./abc-tokens` |
| `abc-music.css` | `FAILED_BLOCK_CSS` then `INTERACTIVE_CSS` as a file (written from the constant, a test keeps them equal; Biome skips it), published |
| `src/engine/` | the abc2svg adapter: `node.ts` (loading), `draw.ts` (drawing), `cleanMarkup.ts`, `scriptDirectives.ts`, `chordSpaces.ts`, `firstLineNumber.ts`, `titleHeading.ts`, `types.ts`, `sha1.ts` (sync, for font class names), `version.ts`, offsets, `warnings.ts` (messages 1-based, prefix off, unknown decorations placed) |
| `vendor/abc2svg/` | abc2svg 1.23.7, **unmodified**, LGPL-3.0-or-later: COPYING, COPYING.LESSER, NOTICE, SHA256SUMS; `snd-1.js` built from the tag by upstream's rule, `Scc1t2/` its default sound font, **traditional instruments only** (`src/tradInstruments.ts`, default flute 73; a new abc2svg release keeps the same subset) |
| `tools/abc2svg/build-module.mjs` | rebuilds one abc2svg script from a source tree as upstream's `jscu` rule does (how `snd-1.js` was made; reproduces upstream's 1.23.8 file) |
| `test/` | Vitest; `fixtures/parity/` written by the app's code; `fixtures/failed/` the package's own failed-block HTML, written by `parity.test.ts` (`toMatchFileSnapshot`, `-u` to rewrite) and read by the browser test |
| `tools/parity/` | regenerates the parity fixtures from the app checkout (README there) |
| `demo/`, `tools/demo/` | the demo page and its static server (`npm run demo`), not published |
| `fonts.css` | local aliases for the `Bookman` text face, published |

Comments in `src/engine/` that cite `docs/SCORE-ENGINE.md` and other docs
refer to the AbcMusicStudio repository.

## Rules

- **abc2svg stays separate and unmodified** (LGPL; the package is MIT). It is
  read at run time from `vendor/abc2svg/` (resolved from `import.meta.url`,
  two levels above `src/engine/` and `dist/engine/`), never imported,
  bundled or minified. `test/vendor.test.ts` checks every file against
  `SHA256SUMS`. A new abc2svg release replaces the folder whole and updates
  `ABC2SVG_VERSION`, `SHA256SUMS` and NOTICE.
- **No globals in Node.** Nothing is assigned to `globalThis`; abc2svg runs in a
  `node:vm` context (code generation from strings off), DOMPurify on a
  private jsdom window. `test/noGlobals.test.ts` guards it. In the browser
  abc2svg's own script defines `abc2svg` and `Abc` on the page, as it always
  does; nothing else.
- **Shared code stays environment-free.** Only `index.ts`, `nodeRender.ts`
  and `engine/node.ts` may import `node:*` or jsdom; `browser.ts` and what it
  imports must not (the browser bundle would break). abc2svg is never given
  `abc2svg.el`, so it measures with its tables and the browser's HTML is the
  Node HTML.
- **Browser tests** (`test/browser*.test.ts`) run in jsdom with scripts on,
  against a local server (`test/browser/server.ts`). Vitest rewrites
  `new URL(…, import.meta.url)` into a page address there, and makes
  `document.defaultView` a copy of the window; the tests point it back at
  `jsdom.window`, where scripts run. jsdom has no Web Audio:
  `browserLive.test.ts` gives the page a stand-in `AudioContext` and serves a
  stand-in `snd-1.js` (server `stubs`); real playback is checked in Chrome on
  the demo (an isolated context, a port of its own).
- **Safety is always on**: `withoutScriptDirectives` before abc2svg reads any
  text (module loading included), `cleanDrawingMarkup` on every SVG that
  reaches HTML. No option turns either off.
- **Same output as the app.** `test/parity.test.ts` compares against
  fixtures the app's own code wrote, with `openInApp: false`; with the
  defaults, the only difference allowed is the link after the drawing. A
  block that fails differs on purpose since phase 3 (coloured, messages
  placed): only the message texts are compared with the app's; its HTML is the
  package's own (`fixtures/failed/`), the same in Node and in jsdom.
- **Message places are in the block's own ABC.** Every line the package adds
  before drawing (`%%topspace`, the app's directive header or its missing
  lines, `X:1`, `%%transpose`) is recorded as a `LineInsertion`
  (`abcBlockTuneLines`, `ensureAbcDirectivesLines`) and undone by
  `sourceLine`; a new insertion must be recorded the same way.
- **A failed block's ABC is escaped character by character** (`escapeHtml` in
  `failedBlock.ts`); the `<pre>`'s text is the ABC exactly. Its colours are the
  app editor's for the cerberus theme (`TOKEN_LOOK`), computed from the app's
  `tokenColours`; a change there is copied here. A change to the drawing here is made in
  the app too (or the fixtures regenerated from it, `tools/parity/`) until
  the app draws through this package (plan phase 5).
- **`live` and `play` off = no change.** Every byte of a block's HTML is the
  same as without them (`test/interactiveMarkup.test.ts` runs the parity
  fixtures with both set to `false`). On, Node and the browser write the same
  static markup (`test/fixtures/interactive/`, compared in jsdom), with no
  script and no event attribute; behaviour comes only from `activate`. Play's
  note boxes come from `noteBoxes` in `engine/draw.ts` (abc2svg's `anno_stop`,
  as its `follow` module does); the play data is read by the same drawing, so
  the offsets match the boxes.
- Edited ABC goes through the same `drawBlockHtml` path as the page's: never
  draw typed text any other way.
- Fixtures and examples are generic or the owner's; never thesession.org
  tunes.
- Installing from scratch without the lockfile crashes npm 11.5's arborist on
  Vitest 5's optional peers (`Cannot read properties of null (reading
  'edgesOut')`); `npm install --legacy-peer-deps` works (vite is a direct dev
  dependency for that reason). With the lockfile, `npm install` and `npm ci`
  are fine.
- ESM, TypeScript, `.js` extensions on relative imports (NodeNext). Biome
  formatting, double quotes, 120 columns.

## What the app has that the package left out

`src/engine/draw.ts` is the app's `abc2svgDraw` cut to what a markdown block
uses: no hit rectangles or note ink, no staves taken apart for tablature, no
print template (`musicFormat`), no phone line cuts, no single-tune selection,
no symbol list. `tuneFamily.ts` returns the family only and accepts a
`%abcms:backing` style for any known family without checking the template
name. `cleanMarkup.ts` accepts DOMPurify 3.5's nullable fragment.
