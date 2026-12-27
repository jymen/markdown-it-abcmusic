import { abcBlockTuneLines, sourceLine } from "./abcBlock.js";
import type { LineInsertion } from "./abcDirectives.js";
import { cleanDrawingMarkup, type MarkupPurifier } from "./engine/cleanMarkup.js";
import { abc2svgDraw, abcjsSizedLayout } from "./engine/draw.js";
import { withoutScriptDirectives } from "./engine/scriptDirectives.js";
import { sha1Hex } from "./engine/sha1.js";
import type { Abc2svgGlobal, Abc2svgTune } from "./engine/types.js";
import { type AbcBlockMessage, abc2svgWarning, placeDecorations } from "./engine/warnings.js";
import { escapeHtml, failedBlockHtml } from "./failedBlock.js";
import { interactiveBlockHtml, isInteractive } from "./interactiveMarkup.js";
import { openInAppUrl } from "./openInApp.js";
import { type ResolvedOptions, WORDS } from "./options.js";

/**
 * Drawing and HTML of one block, the same in Node and in the browser: nothing here loads abc2svg or names a window.
 * The entry points (`index.ts` for Node, `browser.ts`) give the engine and the purifier.
 */

export { escapeHtml };

/**
 * What one block draws to: abc2svg's SVG markup, or, when it drew nothing, abc2svg's messages, each placed by line and
 * column (1-based) in the block's own ABC.
 */
export type AbcBlockDrawing =
  | { readonly kind: "drawn"; readonly svg: string }
  | { readonly kind: "failed"; readonly messages: readonly AbcBlockMessage[] };

/**
 * abc2svg names its font classes `f0`, `f1`… and writes a stylesheet for them, which applies to the whole document.
 * A block's classes are named after its own text, so two blocks with the same text share the same rules and any
 * other pair, or a score the host page draws itself, never meets.
 */
const fontClassSuffix = (text: string): string => `-m${sha1Hex(text).slice(0, 10)}`;

/** The text abc2svg reads for a block, and the whole lines added to the block's ABC to make it. */
export interface BlockText {
  readonly text: string;
  readonly insertions: readonly LineInsertion[];
}

/**
 * The text abc2svg reads for a block: the app's directives with the chosen faces (`abcBlockTune`), and a first line
 * `%%transpose` when the block is transposed. Script directives are still in it; `abc2svgDraw` and the module
 * loaders read it through `withoutScriptDirectives`.
 */
export function blockText(abc: string, options: ResolvedOptions): BlockText {
  const tune = abcBlockTuneLines(abc, options.fonts);
  return options.transpose === 0
    ? tune
    : { text: `%%transpose ${options.transpose}\n${tune.text}`, insertions: [...tune.insertions, { at: 0, count: 1 }] };
}

/** The text abc2svg's module loader scans for the `%%` modules a block needs. */
export const moduleScanText = (block: BlockText): string => withoutScriptDirectives(block.text);

const failed = (messages: readonly AbcBlockMessage[]): AbcBlockDrawing => ({ kind: "failed", messages });

/** A message of the package's own, with no place. */
const unplaced = (message: string): AbcBlockMessage => ({ message, line: null, column: null });

/**
 * abc2svg's messages placed in the block's own ABC: lines the package added are counted out, a place on one of those
 * lines is dropped, and a place past the block's last line (the end of the text) is put at the end of that line.
 */
function blockMessages(
  messages: readonly { message: string; line: number; column: number }[],
  block: BlockText,
  abc: string,
): AbcBlockMessage[] {
  const lastLine = abc.replace(/\n$/, "").split("\n").length;
  const placed = messages.map((m) => {
    const line = Number.isFinite(m.line) ? sourceLine(block.insertions, m.line) : null;
    const warning = abc2svgWarning(m.message, line, line === null ? null : m.column);
    return warning.line !== null && warning.line > lastLine ? { ...warning, line: lastLine, column: null } : warning;
  });
  return placeDecorations(placed, abc);
}

/** abc2svg's drawing of a block's text, with the block's size and font classes; note boxes when Play is on. */
function drawWithOptions(engine: Abc2svgGlobal, text: string, options: ResolvedOptions) {
  const layout = abcjsSizedLayout(options.staffWidth);
  return abc2svgDraw(engine, text, {
    fontClassSuffix: fontClassSuffix(text),
    layout: options.scale === 1 ? layout : { ...layout, scale: (layout.scale ?? 1) * options.scale },
    noteBoxes: options.play,
  });
}

/**
 * Draws a block's text (`blockText`) at the size abcjs drew it at `staffWidth`, times `scale`. The modules the text
 * needs must be loaded already. The SVG is abc2svg's own, before cleaning. `abc` is the block's ABC, which a failed
 * drawing's messages are placed in. With Play on, each note and rest carries an invisible box its player lights.
 */
export function drawBlockText(
  engine: Abc2svgGlobal,
  block: BlockText,
  abc: string,
  options: ResolvedOptions,
): AbcBlockDrawing {
  const { text } = block;
  try {
    const drawing = drawWithOptions(engine, text, options);
    if (drawing.markup.includes("<svg")) {
      return { kind: "drawn", svg: drawing.markup };
    }
    const messages = blockMessages(drawing.messages, block, abc);
    return failed(messages.length > 0 ? messages : [unplaced(WORDS[options.lang].nothingToDraw)]);
  } catch (err) {
    return failed([unplaced(String(err))]);
  }
}

/**
 * The play data of a block's tunes, read by the same drawing as the block's (so the offsets the player reports are
 * those of the note boxes on the page). The modules the text needs must be loaded already.
 */
export const blockTunes = (engine: Abc2svgGlobal, block: BlockText, options: ResolvedOptions): readonly Abc2svgTune[] =>
  drawWithOptions(engine, block.text, { ...options, play: true }).tunes;

/** A block that failed before abc2svg could read it (in the browser: abc2svg not loaded). */
export const failedDrawing = (message: string): AbcBlockDrawing => failed([unplaced(message)]);

/** The "Open in AbcMusicStudio" link of a drawn block, or nothing when the option is off. */
function openInAppLink(abc: string, options: ResolvedOptions): string {
  if (!options.openInApp) {
    return "";
  }
  const href = escapeHtml(openInAppUrl(withoutScriptDirectives(abc), options.lang));
  return `<p class="abc-music__open"><a href="${href}" target="_blank" rel="noopener">${WORDS[options.lang].openInApp}</a></p>`;
}

/**
 * One block as HTML: the cleaned drawing in `<div class="abc-music">` with the link under it, or, when nothing was
 * drawn, `<div class="abc-music abc-music--error">` with a heading, the ABC coloured and escaped in a `<pre>`, and
 * abc2svg's messages with their places (failedBlock.ts). With live mode or Play on, that block is wrapped with its
 * ABC, its options and its (hidden) buttons for the browser to activate (interactiveMarkup.ts), unless `wrap` is
 * false (live mode redrawing the block inside its wrapper).
 */
export function blockHtml(
  drawing: AbcBlockDrawing,
  abc: string,
  options: ResolvedOptions,
  purifier: MarkupPurifier,
  wrap = true,
): string {
  const html =
    drawing.kind === "drawn"
      ? `<div class="abc-music">${cleanDrawingMarkup(purifier, drawing.svg)}${openInAppLink(abc, options)}</div>\n`
      : failedBlockHtml(abc, drawing.messages, options.lang);
  return wrap && isInteractive(options)
    ? interactiveBlockHtml(html.replace(/\n$/, ""), abc, options, drawing.kind === "drawn")
    : html;
}
