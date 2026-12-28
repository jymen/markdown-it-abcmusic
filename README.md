# markdown-it-abcmusic

[![npm](https://img.shields.io/npm/v/markdown-it-abcmusic.svg)](https://www.npmjs.com/package/markdown-it-abcmusic)
[![licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**npm:** [`markdown-it-abcmusic`](https://www.npmjs.com/package/markdown-it-abcmusic) · `npm install markdown-it markdown-it-abcmusic`

A [markdown-it](https://github.com/markdown-it/markdown-it) plugin that draws
music written in [ABC notation](https://abcnotation.com/) as SVG, with
[abc2svg](https://chiselapp.com/user/moinejf/repository/abc2svg).

It is the drawing [AbcMusicStudio](https://www.abcmusicstudio.org) uses for
the music in its notes, help pages and profiles, taken out of the app: a block
drawn here is the same SVG the app draws.

> **1.0**: drawing in Node and in the browser, with the options below; a
> block that cannot be drawn shows its ABC coloured and abc2svg's messages
> with their lines; opt-in live editing and playback in the browser. Install
> it with `npm install markdown-it-abcmusic`.

![The demo page](docs/demo-light.png)

## Syntax

A block starts with a line beginning `:::abc` and ends with a line that is
`:::`. Everything between is ABC:

```markdown
:::abc
X:1
T:Scale
M:4/4
L:1/8
K:C
CDEF GABc|
:::
```

Two shorter forms:

- **After text.** `:::abc` may follow text on its line, with a space before
  it. The text stays a paragraph above the music:

  ```markdown
  An example: :::abc
  M:2/4
  L:1/8
  K:G
  GA Bc|dB A2|
  :::
  ```

- **On one line.** `:::abc <ABC> :::`, closed by ` :::` at the end of the
  line. The fields before `K:` go back on their own lines; with no `K:`,
  `K:C` is added:

  ```markdown
  The opening bar: :::abc M:6/8 L:1/8 K:D dor DEF GAB| :::
  ```

A block with no closing `:::` stays text, and so does `` `:::abc` `` quoted in
prose or `word:::abc`. A tune without an `X:` line is drawn as tune 1.

The plugin adds the fonts AbcMusicStudio writes at the head of a score
(`Bookman-Light` for text, `Satisfy` for chord symbols, a title face chosen
from the tune's tradition) unless the ABC sets its own; see [Fonts](#fonts).

## Usage in Node

```bash
npm install markdown-it markdown-it-abcmusic
```

```ts
import MarkdownIt from "markdown-it";
import markdownItAbcMusic from "markdown-it-abcmusic";

const md = new MarkdownIt().use(markdownItAbcMusic);
const html = md.render(":::abc\nX:1\nK:G\nGABc dedB|\n:::\n");
```

Each block becomes:

```html
<div class="abc-music"><svg …>…</svg><p class="abc-music__open"><a href="https://www.abcmusicstudio.org/learn#t=…" target="_blank" rel="noopener">Open in AbcMusicStudio</a></p></div>
```

A block abc2svg draws nothing for shows its ABC and abc2svg's messages
instead (no link); see [A block that cannot be drawn](#a-block-that-cannot-be-drawn).

## Usage in the browser

The same import works in a page. Bundlers that read the `browser` export
condition (Vite, webpack 5, Rollup with node-resolve's `browser` option,
esbuild with `--platform=browser`) pick `dist/browser.js`, which has the same
default export and options, and two more functions. You can also import
`markdown-it-abcmusic/browser` explicitly.

```ts
import MarkdownIt from "markdown-it";
import markdownItAbcMusic, { drawPending, loadAbc2svg } from "markdown-it-abcmusic";

const md = new MarkdownIt().use(markdownItAbcMusic);

await loadAbc2svg();                 // optional, see below
element.innerHTML = md.render(text);
await drawPending(element);          // draws what md.render could not yet
```

**How abc2svg is loaded.** abc2svg is not bundled into the package's
JavaScript (it is LGPL, see Licence). The browser build loads it the first
time a block needs it, once per page, by adding `<script>` elements for its
unmodified files: the core (`abc2svg-1.js`) and the tune-heading module, then
any other module a block's `%%` directives ask for (`%%MIDI`, `%%grid`,
`%%ambitus`…), each only when a block uses it.

markdown-it renders synchronously and a script loads asynchronously, so:

- a block rendered **before** abc2svg is loaded becomes a placeholder,
  `<div class="abc-music abc-music--pending" aria-busy="true"><pre>…the ABC…</pre></div>`
  (readable as text if scripts never run), and the load starts;
- `drawPending(root = document)` waits for the load and replaces every
  placeholder under `root` with its drawing, in order; it resolves to how many
  it drew, and is safe to call again or on a root without any;
- after `await loadAbc2svg()`, `md.render` draws at once, except a block that
  needs a module not loaded yet: it stays a placeholder for `drawPending`.
  `isAbc2svgLoaded()` tells which state the page is in.

Each placeholder is drawn with the options of the `md.use` that wrote it, and
`drawPending` then activates the live and Play blocks under `root` (see [Live
mode and Play](#live-mode-and-play)). If abc2svg cannot be fetched, the block shows its ABC and "abc2svg could not be
loaded"; a later call tries again.

**Where the files come from.** By default each file's address is written
`new URL("../vendor/abc2svg/<file>", import.meta.url)` in the package, which
Vite and webpack 5 turn into files copied beside your build (fetched only when
needed), and which resolves to the package's `vendor/abc2svg/` when the page
loads `dist/` unbundled (an import map, as the demo does). Give your own
folder when that does not fit (a CDN, a strict Content Security Policy, a
bundler that does not handle that form, such as esbuild):

```ts
md.use(markdownItAbcMusic, { abc2svgUrl: "/static/abc2svg/" });
```

Copy `node_modules/markdown-it-abcmusic/vendor/abc2svg/` there (it is also
exported as `markdown-it-abcmusic/vendor/abc2svg/*`). The first `md.use` that
starts the load decides the address for the page.

With Vite's dev server, add the package to `optimizeDeps.exclude`: the
pre-bundler moves the code to `.vite/deps` and the default addresses would
point there.

abc2svg defines its own two globals on the page (`abc2svg`, `Abc`), as it does
in any browser; a page that already loaded abc2svg keeps its copy. abc2svg is
never given the page's DOM to measure text, so it uses its width tables, as in
Node: a block is the **same HTML in Node and in the browser** (checked in
Chrome on the demo, and in the tests on jsdom). The Content Security Policy
must allow scripts from the abc2svg folder; no `unsafe-eval` is needed.

DOMPurify runs on the page's own window in the browser, and on a private
jsdom window in Node.

### Size

Measured for 1.0.0-alpha.3 (gzip -9, esbuild 0.25 minified bundle of
`dist/browser.js` with code splitting, markdown-it excluded as the host's own).
alpha.2 was 15.5 kB gzip; the live and Play markup, its stylesheet and
`activate` added 2.2 kB to the core. Live mode and the player are separate
chunks, loaded only when used.

| What | Raw | Gzip | When |
|---|---|---|---|
| package code | 43 kB | 17.7 kB | in your bundle |
| package code + DOMPurify 3.5 | 78 kB | 31.1 kB | in your bundle |
| live mode and the buttons (`interactive.js`) | 5.3 kB | 2.0 kB | when a page holds a `live` or `play` block |
| the player glue (`sound.js`) | 11 kB | 1.5 kB | at the first Play |
| `abc2svg-1.js` | 327 kB | 109 kB | fetched at the first block |
| `tunhd-1.js` | 2.9 kB | 1.4 kB | fetched at the first block |
| another module (`grid-1.js`, `MIDI-1.js`…) | 1–24 kB | | only for a block that asks for it |
| `snd-1.js` (abc2svg's player) | 52 kB | 17 kB | at the first Play |
| a sound font instrument (`Scc1t2/73.js`, flute) | 16 kB | | at the first Play, per instrument the music uses (3–91 kB; the 23 shipped: 0.5 MB) |

## A block that cannot be drawn

When abc2svg draws nothing for a block (an error, or no music), the block
shows a heading, its ABC coloured the way AbcMusicStudio's editor colours it,
each line numbered, and abc2svg's messages under it, each with its line and
column **counted in the block's own ABC** (line 1 is the first line after
`:::abc`, wherever the block sits in the page, and the directives the package
adds before drawing are not counted). The lines and columns the messages point
at are marked in the source.

![A failed block, light page](docs/failed-block-light.png)
![The same on a dark page](docs/failed-block-dark.png)

```html
<div class="abc-music abc-music--error">
  <style>/* the rules below */</style>
  <p class="abc-music__heading">This music could not be drawn</p>
  <pre class="abc-music__source"><span class="abc-music__line"><span class="abc-tok-field">X:</span><span class="abc-tok-fieldValue">1</span></span>
<span class="abc-music__line abc-music__line--flagged"><span class="abc-tok-field">Q:</span><span class="abc-tok-fieldValue abc-music__at">1</span><span class="abc-tok-fieldValue">/4=zz</span></span>…</pre>
  <p class="abc-music__messages-label">Messages from abc2svg</p>
  <ul class="abc-music__messages"><li class="abc-music__message"><span class="abc-music__place">Line 2, column 3</span> Bad tempo value</li>…</ul>
</div>
```

(Shown indented here; the real output is on one line, apart from the `<pre>`.)

- Every character of the ABC and of the messages is escaped: a `<script>` or a
  `&` in a score is shown as text. The `<pre>`'s text is exactly the block's
  ABC (the line numbers are CSS, not text).
- The heading, the label and "Line … column …" follow `lang` ("Cette musique
  n'a pas pu être dessinée", "Messages d'abc2svg", "Ligne 2, colonne 3");
  abc2svg's own messages are in English.
- Each token has a class `abc-tok-<kind>`: `note`, `bar`, `repeat`, `ending`,
  `chord`, `annotation`, `decoration`, `grace`, `tuplet`, `slurTie`, `length`,
  `rest`, `accidental`, `field`, `fieldValue`, `inlineField`, `lyrics`,
  `directive`, `comment`, `text`. White space has none.

**Colours and theming.** The block carries its stylesheet (also published as
`markdown-it-abcmusic/abc-music.css`, the same rules, and exported as
`FAILED_BLOCK_CSS`). Every selector is wrapped in `:where()`, so any rule your
page writes for these classes wins, and every colour is a custom property with
the editor's colour as its fallback:

```css
.my-docs { --abc-tok-note: #0b3d2e; --abc-tok-bar: #7a1f5c; --abc-music-flagged: #fff3c4; }
```

The variables are `--abc-tok-<kind>`, `--abc-music-line-number`,
`--abc-music-flagged` (a marked line's background) and `--abc-music-at` (the
wavy underline at a column). The defaults are AbcMusicStudio's editor colours
for its default theme, light and dark, chosen by CSS `light-dark()`, which
follows the page's `color-scheme`: declare `color-scheme: dark` (or `light
dark`) on a dark page, as you would for form controls. A browser without
`light-dark()` (before 2024) keeps the page's text colour. Where a Content
Security Policy refuses inline styles, the `<style>` is ignored: link
`abc-music.css` instead. The block's box (padding, border, font) is the
page's to style.

The token reader is exported too, as `markdown-it-abcmusic/abc-tokens`
(`readAbcTokens(line, context)`, `ABC_START_CONTEXT`, `AbcTokenKind`…): one
line of ABC in, every character in exactly one token out, no DOM and no
editor library. `colouredAbcHtml(abc, messages?)` gives the coloured `<pre>`
content alone.

## Options

The same in Node and in the browser. Every one is optional; a value out of
range throws at `md.use`, never while rendering.

| Option | Default | Meaning |
|---|---|---|
| `staffWidth` | `740` | Width the music is laid out at, in abcjs's units (the size 0.0.x drew at). |
| `scale` | `1` | Size of the music: notes, staves and text grow by this factor inside the same width, so fewer bars fit on a line (abc2svg's `%%scale`). 0.25 to 4. |
| `fonts` | AbcMusicStudio's | `{ text, chords, title }`, each a family or a list of families: `{ chords: ["Segoe Print", "cursive"] }`. An absent one keeps the default. See [Fonts](#fonts). |
| `transpose` | `0` | Semitones, -36 to 36, applied by abc2svg itself (`%%transpose`): notes, key signature and chord symbols move; the ABC is not rewritten, and the link carries it as written. A block's own `%%transpose` in its tune header adds to it. |
| `lang` | `"en"` | `"en"` or `"fr"`: the package's own words (the link, a failed block's heading, "Messages from abc2svg", "Line … column …", "nothing to draw", "abc2svg could not be loaded") and the link's pages (`/fr/…`). abc2svg's messages stay in English. |
| `openInApp` | `true` | The "Open in AbcMusicStudio" link under each drawn block. `false` removes it. |
| `abc2svgUrl` | the package's `vendor/abc2svg/` | Browser only: the folder abc2svg's files are fetched from. |
| `live` | `false` | An "Edit" button under each block: the reader changes the ABC in a text box and sees it redrawn. See [Live mode and Play](#live-mode-and-play). |
| `play` | `false` | A "Play" button under each drawn block, abc2svg's own player and sound font, loaded at the first press. See [Live mode and Play](#live-mode-and-play). |

```ts
md.use(markdownItAbcMusic, { staffWidth: 600, scale: 1.2, transpose: -2, lang: "fr", openInApp: false });
```

### The "Open in AbcMusicStudio" link

On by default, under each drawn block (never under a block that failed). It
opens [AbcMusicStudio](https://www.abcmusicstudio.org)'s `/learn` page with
the tune, where a reader can play it, slow it down, and add it to an account.

- The tune travels in the URL **fragment** (`/learn#t=…`): `{"abc": …}` as
  JSON, deflate-raw and base64url, the format AbcMusicStudio's "Learn this
  tune" links use. A fragment is never sent to a server or in a `Referer`.
  To stay synchronous and identical in Node and browsers, the deflate stream
  is written uncompressed (stored blocks), so the address is about 1.4 times
  the length of the ABC.
- What travels is the block's ABC as written, script directives removed; the
  `transpose` and `fonts` options are not carried.
- `/learn` takes one tune with a `K:` line, up to 64 KB. A block with several
  `X:` tunes, no `K:` line, or more text links to `/abc-check` ("Check my
  ABC") instead, which opens empty: the reader pastes the tune there.
- With `lang: "fr"` the link goes to `/fr/learn` and `/fr/abc-check`.

`openInAppUrl(abc, lang)` gives the address on its own.

### Fonts

The defaults are AbcMusicStudio's faces:

| Text | Face named | How to load it |
|---|---|---|
| words, history, composer | `Bookman-Light`, which abc2svg writes as family `Bookman`, weight 300 | `import "markdown-it-abcmusic/fonts.css"` maps `Bookman` to a Bookman the system has (TeX Gyre Bonum, Bookman Old Style, URW Bookman); or declare `@font-face { font-family: "Bookman" }` with [TeX Gyre Bonum](https://www.gust.org.pl/projects/e-foundry/tex-gyre/bonum)'s files (GUST Font License), as AbcMusicStudio does |
| chord symbols | `Satisfy` | Google Fonts |
| titles | per tradition: `Almendra` bold (Irish, Scottish), `Lora` bold (Breton, Canadian), `Rye` (American), `Spectral` (English), `Cinzel` (others) | Google Fonts |

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Satisfy&family=Cinzel&family=Almendra:wght@400;700&family=Lora:wght@700&family=Rye&family=Spectral&display=swap" />
```

A face the page does not have is drawn in the browser's default font
(usually a serif). The default drawing names the faces alone, without a
generic fallback, so that it stays byte for byte what AbcMusicStudio draws;
to get a fallback, name your faces with one:

```ts
md.use(markdownItAbcMusic, {
  fonts: { text: ["Georgia", "serif"], chords: ["Satisfy", "cursive"], title: "Lora bold" },
});
```

A list is written as CSS writes it (names with spaces quoted, generic
families bare); a single string is passed as an abc2svg font spec, so it may
end with `bold` or `italic`. Names hold letters, digits, spaces, `-`, `_`,
`.` only. A `title` given replaces the per-tradition choice for every tune;
a score that names its own fonts keeps them.

### Other exports

Node: `drawAbcBlock(abc, options?)` gives the drawing, or abc2svg's messages
(`{ message, line, column }`, 1-based in the block's ABC, null where there is
no place), without markdown; `abcBlockHtml(abc, options?)` the HTML of one block;
`cleanSvg(svg)` the cleaning below. Both: `withoutScriptDirectives(abc)` the
script guard; `abcBlockRule(md)` only the parsing rule (tokens of type
`abc_block`, for a renderer of your own); `oneLineAbc` and `abcBlockTune` the
text transformations above; `openInAppUrl`; `ABC2SVG_VERSION`;
`colouredAbcHtml` and `FAILED_BLOCK_CSS` (above). Browser:
`loadAbc2svg`, `drawPending`, `isAbc2svgLoaded`, `activate`.

## Live mode and Play

Both are off by default, and with both off nothing changes: the HTML is byte
for byte what it was. Turn either on with `md.use`, in Node or in the browser:

```ts
md.use(markdownItAbcMusic, { live: true, play: true });
```

**The markup.** A block is then wrapped, in Node and in the browser alike,
with its ABC and its options in data attributes, and its buttons, hidden until
a script activates them (a page without the browser entry shows the music as
before and no dead button):

```html
<div class="abc-music-block" data-abc-music-abc="…" data-abc-music-options='{"live":true,"play":true}'>
  <style>…</style>
  <div class="abc-music">…the drawing and its link, or the failed block…</div>
  <div class="abc-music__controls" role="group" aria-label="Music" hidden>
    <button type="button" class="abc-music__button" data-abc-music-action="play">Play</button>
    <button type="button" class="abc-music__button" data-abc-music-action="edit" aria-expanded="false">Edit</button>
  </div>
</div>
```

With `play`, each note and rest of the drawing also carries an invisible box,
`<rect class="abc-music__note" data-abc-music-note="…" fill-opacity="0">`,
which lights while the note sounds; the rest of the SVG is unchanged.

**Activating it.** `drawPending(root)` activates the blocks it draws and every
other one under `root`. For HTML rendered in Node (or by `md.render` after
`loadAbc2svg()`), call `activate(root = document, { abc2svgUrl? })` once the
HTML is in the page. The code for it (2 kB gzip) is loaded only when such a
block is there, and abc2svg only when a block is edited or played.

```ts
import { activate } from "markdown-it-abcmusic";   // the browser entry
await activate(document.querySelector("article"));
```

**Live mode** (`live: true`). "Edit", or a click on the drawing (not on its
link), opens the block's ABC in a labelled text box under the buttons. The
music is redrawn as the reader types (after a quarter of a second); while the
text does not draw, the block shows the [failed block](#a-block-that-cannot-be-drawn)
with its messages placed, and draws again once fixed. "Reset" brings the
original back. Nothing is saved anywhere: the edits live in the page until it
is reloaded. The "Open in AbcMusicStudio" link follows the edited ABC. Escape
in the text box closes it and gives the focus back to "Edit". The script guard
and the SVG cleaning apply to what the reader types exactly as to the page's
text: a typed `%%beginjs` is a comment, and nothing it names is fetched.

**Play** (`play: true`). "Play" loads abc2svg's own player, `snd-1.js`, and
the instruments of its default sound font (`Scc1t2`, one file per General MIDI
program, fetched as the music needs them), then plays every tune of the block in turn, lighting each
note as it sounds. The button becomes "Stop"; another block's Play stops the
first; editing a block stops it. The score's `%%soundfont` address is ignored:
the music plays on the vendored font only. abc2svg's MIDI output is not used,
so no browser asks for MIDI access. A browser without Web Audio says so in the
block.

**Instruments.** The package ships the instruments of traditional music only,
not the whole 5 MB font: hammered dulcimer (15), accordion (21), harmonica
(22), bandoneon (23), nylon and steel guitars (24, 25), basses (32, 33),
violin, viola and cello (40–42), harp (46), oboe for the bombarde (68),
clarinet (71), piccolo (72), flute (73), recorder (74), pan flute (75), whistle
(78), banjo (105), bagpipe (109), fiddle (110) and shanai (111). A voice plays
the flute unless the score names another with `%%MIDI program <n>`; a program
not in that list (piano, organ…) plays the flute too. The drum kit is not
shipped: drums a score asks for (`%%MIDI drum`, `%%MIDI channel 10`)
are not heard, and the block's status line says an instrument is missing.

**Accessibility.** Every control is a `<button type="button">` with its name in
the block's language (Play/Stop, Edit, Reset; Écouter/Arrêter, Modifier,
Rétablir), the buttons sit in a labelled group, "Edit" carries `aria-expanded`
and `aria-controls`, the text box has a `<label>` and a hint, and a status line
(`role="status"`) says when the edited music stops or starts drawing again, or
that sound is unavailable. Focus
shows a visible outline. The lit note does not move; its short fade is turned
off under `prefers-reduced-motion`. Checked in Chrome with Tab, Enter and
Space.

**Styling.** The rules are in each block's `<style>` and in `abc-music.css`
(classes `abc-music__controls`, `abc-music__button`, `abc-music__editor`,
`abc-music__hint`, `abc-music__status`, `abc-music__note--on`; custom
properties `--abc-music-focus`, `--abc-music-note`, `--abc-music-border`,
`--abc-music-muted`), each selector in `:where()` so the page's rules win.

**Content Security Policy.** No `eval` and no inline event attribute: the
behaviour is attached with listeners. What a policy must allow:

- `script-src` the abc2svg folder (as for drawing): `snd-1.js` and the sound
  font files `Scc1t2/<n>.js` are loaded as scripts from it;
- `style-src 'unsafe-inline'` for the blocks' own `<style>`, or link
  `abc-music.css` instead; `snd-1.js` also adds a small `<style>` of its own
  (for abc2svg's own note-following, unused here), which a strict policy
  refuses harmlessly;
- nothing for Web Audio itself (an `AudioContext` needs no directive); the
  audio context is created in the click on Play, as browsers require.

With `abc2svgUrl`, put the `Scc1t2/` folder in that folder too.

## Demo

```bash
npm run demo     # builds, then serves http://127.0.0.1:5199/ (DEMO_PORT to change)
```

Several blocks with every option, the placeholders drawn by `drawPending`, a
light and a dark page (`?theme=dark`; abc2svg draws in `currentColor`, so the
music takes the text colour), two blocks abc2svg cannot draw (English and
French), two live and Play blocks (one in French, on a flute), and an editor
that redraws on every keystroke. Screenshots: `docs/live-play-light.png`,
`docs/live-play-dark.png`.
No bundler: the page imports `dist/browser.js` through an import map.

## Safety

The plugin is meant for text other people write (comments, profiles, wikis),
so both guards are always on:

- **No code from a score runs.** abc2svg can run JavaScript a score carries
  (`%%beginjs`), load scripts (`%%loadjs`) and copy raw markup into the
  drawing (`%%beginsvg`, `%%beginml`, `%%show_source`, font directives). Those
  lines are made comments before abc2svg reads the text, in Node and in the
  browser alike, and a `%%loadjs` or module name is only ever looked up among
  the vendored files. In Node, abc2svg also runs in a `node:vm` context of
  its own with code generation from strings disabled.
- **The SVG is cleaned.** Every drawing goes through
  [DOMPurify](https://github.com/cure53/DOMPurify) with only the SVG elements
  abc2svg draws allowed, no outside address (`href`, `url(…)`, image
  functions), and its stylesheet reduced to the rule shapes abc2svg writes,
  scoped so that it cannot style the rest of the page. Each block's font
  classes are named after its own text, so two blocks never restyle each
  other.

A block that cannot be drawn shows its ABC escaped, character by character,
inside the package's own markup; its `<style>` is the package's, never the
score's.

In Node the plugin never sets anything on `globalThis`: DOMPurify works on a
private jsdom window. Font names given in `fonts` are checked at `md.use`
(nothing that could end a directive line). The link's address is built by the
package, never taken from the text.

## Licence

markdown-it-abcmusic is MIT-licensed (`LICENSE`).

It ships abc2svg 1.23.7 by Jean-François Moine, which is licensed under the
**LGPL-3.0-or-later**, as unmodified separate files in `vendor/abc2svg/`, with
the licence texts (`COPYING.LESSER`, `COPYING`) and a `NOTICE`. The package's
code does not bundle, minify or change abc2svg: it reads those files at run
time (in Node), or the page fetches them as separate scripts (in the
browser). A bundler copies them as separate asset files, which keeps them
separate and replaceable. You can replace them with another abc2svg 1.x build; `SHA256SUMS` lists
the shipped files and the tests check them.

The player, `snd-1.js`, is abc2svg 1.23.7's, built from its tagged source by
abc2svg's own build rule (upstream no longer offers 1.23.7 as built files;
`tools/abc2svg/build-module.mjs`, which rebuilds upstream's 1.23.8 `snd-1.js`
byte for byte). The sound font, `vendor/abc2svg/Scc1t2/`, is abc2svg's default
one as abc2svg distributes it (the Scc1t2 SoundFont, credited by abc2svg to
the HammerSound collection), its traditional instruments only, each file
unchanged; see `vendor/abc2svg/NOTICE`.

### Third-party material

| Material | Author | Terms |
|---|---|---|
| abc2svg 1.23.7 (`vendor/abc2svg/*.js`) | Jean-François Moine | LGPL-3.0-or-later (`COPYING.LESSER`, `COPYING`) |
| SoundFont 2 parser inside `snd-1.js` | imaya / GREE Inc, Colin Clark | MIT |
| Scc1t2 sound font, 23 instruments (`vendor/abc2svg/Scc1t2/`) | the HammerSound collection | no licence stated by its authors; redistributed unchanged, with this credit, as abc2svg redistributes it |

The MIT licence of markdown-it-abcmusic covers the package's own code only,
not this material, which keeps its own terms.

## Migrating from 0.0.x

- **The syntax is unchanged** (`:::abc` … `:::`), and two shorter forms are
  added (after text, and on one line).
- **The drawing changes**: abc2svg instead of abcjs. The size is kept (staff
  lines as far apart as abcjs drew them at its default width), but the SVG
  markup, the spacing and the fonts differ. A page that styled abcjs's classes
  (`abcjs-note`, …) needs new rules; the wrapper is still
  `<div class="abc-music">`.
- **No globals.** 0.0.x set Node's `window`, `document`, `HTMLElement` and
  `SVGElement` for the whole process; 1.x sets nothing.
- **Errors are shown.** A block that cannot be drawn shows its ABC, coloured,
  and abc2svg's messages with their lines (`abc-music--error`) instead of
  throwing.
- **Safe by default**: scripts in a score are not run and the SVG is cleaned
  (see Safety).
- **A link under each block**, "Open in AbcMusicStudio"; `openInApp: false`
  removes it.
- **Nothing is logged.** `VERSION` and `printVersion` are gone, and so is the
  console line on every `md.use`.
- abcjs is no longer a dependency; jsdom and DOMPurify are, for the cleaning.
  markdown-it is a peer dependency (14 or 15). Node 20 or later.
