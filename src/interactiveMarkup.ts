import { escapeHtml } from "./failedBlock.js";
import { type MarkdownItAbcMusicOptions, type ResolvedOptions, resolveOptions, WORDS } from "./options.js";

/**
 * The static markup of a block with live mode or Play on, the same in Node and in the browser: the block as it is
 * without them, wrapped with its ABC and its options in data attributes, and its buttons, hidden until the browser
 * entry activates them (`activate`, `drawPending`). Nothing in it runs: no script, no event attribute.
 *
 * ```html
 * <div class="abc-music-block" data-abc-music-abc="…" data-abc-music-options="{…}">
 *   <style>…</style>
 *   <div class="abc-music">…the drawing, or the failed block…</div>
 *   <div class="abc-music__controls" role="group" aria-label="Music" hidden>
 *     <button type="button" class="abc-music__button" data-abc-music-action="play">Play</button>
 *     <button type="button" class="abc-music__button" data-abc-music-action="edit" aria-expanded="false">Edit</button>
 *   </div>
 * </div>
 * ```
 */

/** The wrapper's class. */
export const BLOCK_CLASS = "abc-music-block";

/** The look of the buttons, the editor and the lit notes; in each block's `<style>` and in `abc-music.css`. */
export const INTERACTIVE_CSS = [
  ":where(.abc-music__controls){display:flex;flex-wrap:wrap;gap:.5rem;margin:.25rem 0 .5rem}",
  ":where(.abc-music__controls[hidden]){display:none}",
  ":where(.abc-music__button){font:inherit;font-size:.875rem;line-height:1.4;padding:.25rem .75rem;border:1px solid currentColor;border-radius:.375rem;background:transparent;color:inherit;cursor:pointer}",
  ":where(.abc-music__button:disabled){opacity:.55;cursor:default}",
  ":where(.abc-music__button:focus-visible,.abc-music__editor textarea:focus-visible){outline:2px solid var(--abc-music-focus,light-dark(#0052b4,#57a1f9));outline-offset:2px}",
  ":where(.abc-music-block--live>.abc-music){cursor:pointer}",
  ":where(.abc-music__editor){display:grid;gap:.25rem;margin:0 0 .5rem}",
  ":where(.abc-music__editor label){font-weight:600;font-size:.875rem}",
  ":where(.abc-music__editor textarea){box-sizing:border-box;width:100%;min-height:8em;padding:.5rem;font:.875rem/1.5 ui-monospace,monospace;color:inherit;background:transparent;border:1px solid var(--abc-music-border,light-dark(#6b6b6b,#8a8a8a));border-radius:.375rem}",
  ":where(.abc-music__hint,.abc-music__status){margin:0;font-size:.8125rem;color:var(--abc-music-muted,light-dark(#555555,#a4a4a4))}",
  ":where(.abc-music__note--on){fill:var(--abc-music-note,light-dark(#cc2921,#f47b74));fill-opacity:.35}",
  "@media (prefers-reduced-motion:no-preference){:where(.abc-music__note){transition:fill-opacity .08s}}",
].join("\n");

/** True when a block gets the interactive markup. */
export const isInteractive = (options: ResolvedOptions): boolean => options.live || options.play;

const DEFAULTS = resolveOptions();

/**
 * The options the browser needs to draw the block again, as `markdownItAbcMusic` takes them: only those that differ
 * from the defaults (`abc2svgUrl` is the page's business and is left out).
 */
export function optionsAttribute(options: ResolvedOptions): MarkdownItAbcMusicOptions {
  const given: { -readonly [K in keyof MarkdownItAbcMusicOptions]: MarkdownItAbcMusicOptions[K] } = {};
  if (options.staffWidth !== DEFAULTS.staffWidth) given.staffWidth = options.staffWidth;
  if (options.scale !== DEFAULTS.scale) given.scale = options.scale;
  if (options.transpose !== DEFAULTS.transpose) given.transpose = options.transpose;
  if (options.lang !== DEFAULTS.lang) given.lang = options.lang;
  if (options.openInApp !== DEFAULTS.openInApp) given.openInApp = options.openInApp;
  if (options.live) given.live = true;
  if (options.play) given.play = true;
  const fonts: { text?: string; chords?: string; title?: string } = {};
  if (options.fonts.text !== DEFAULTS.fonts.text) fonts.text = options.fonts.text;
  if (options.fonts.chords !== DEFAULTS.fonts.chords) fonts.chords = options.fonts.chords;
  if (options.fonts.title !== null) fonts.title = options.fonts.title;
  if (Object.keys(fonts).length > 0) given.fonts = fonts;
  return given;
}

/** A button of the block's own. */
export const buttonHtml = (action: string, label: string, extra = ""): string =>
  `<button type="button" class="abc-music__button" data-abc-music-action="${action}"${extra}>${escapeHtml(label)}</button>`;

/** The block's buttons: Play (disabled while nothing is drawn) and Edit, as the options ask. */
export function controlsHtml(options: ResolvedOptions, drawn: boolean): string {
  const words = WORDS[options.lang];
  const play = options.play ? buttonHtml("play", words.play, drawn ? "" : " disabled") : "";
  const edit = options.live ? buttonHtml("edit", words.edit, ' aria-expanded="false"') : "";
  return `<div class="abc-music__controls" role="group" aria-label="${words.controls}" hidden>${play}${edit}</div>`;
}

/** `inner` (a block's HTML, without its last line break) wrapped as above. */
export function interactiveBlockHtml(inner: string, abc: string, options: ResolvedOptions, drawn: boolean): string {
  const data = escapeHtml(JSON.stringify(optionsAttribute(options)));
  return `<div class="${BLOCK_CLASS}" data-abc-music-abc="${escapeHtml(abc)}" data-abc-music-options="${data}"><style>${INTERACTIVE_CSS}</style>${inner}${controlsHtml(options, drawn)}</div>\n`;
}
