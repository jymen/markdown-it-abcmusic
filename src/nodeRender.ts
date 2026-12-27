import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import { cleanDrawingMarkup } from "./engine/cleanMarkup.js";
import { nodeAbc2svg } from "./engine/node.js";
import { type MarkdownItAbcMusicOptions, type ResolvedOptions, resolveOptions } from "./options.js";
import { type AbcBlockDrawing, blockHtml, blockText, drawBlockText, failedDrawing, moduleScanText } from "./render.js";

/** Drawing in Node: abc2svg in a `node:vm` context (engine/node.ts), DOMPurify on a private jsdom window. */

let purifier: ReturnType<typeof createDOMPurify> | null = null;

/** DOMPurify on a private jsdom window, made on the first drawn block and kept for the process. Never global. */
function serverPurifier(): ReturnType<typeof createDOMPurify> {
  purifier ??= createDOMPurify(new JSDOM("").window);
  return purifier;
}

/**
 * Draws one block's ABC: the app's directives and the family's title font added (`abcBlockTune`), script directives
 * removed, at the size abcjs drew it at `staffWidth`. The SVG is abc2svg's own, before cleaning.
 */
export function drawAbcBlock(abc: string, options: MarkdownItAbcMusicOptions = {}): AbcBlockDrawing {
  return drawResolved(abc, resolveOptions(options));
}

function drawResolved(abc: string, resolved: ResolvedOptions): AbcBlockDrawing {
  const text = blockText(abc, resolved);
  try {
    const engine = nodeAbc2svg();
    // In Node the modules load synchronously, inside this call.
    engine.modules.load(
      moduleScanText(text),
      () => undefined,
      () => undefined,
    );
    return drawBlockText(engine, text, abc, resolved);
  } catch (err) {
    return failedDrawing(String(err));
  }
}

/** The SVG with nothing that runs code, loads an outside address, or styles the page beyond the drawing. */
export function cleanSvg(svg: string): string {
  return cleanDrawingMarkup(serverPurifier(), svg);
}

/**
 * One block as HTML: the cleaned drawing in `<div class="abc-music">` with the "Open in AbcMusicStudio" link, or,
 * when nothing was drawn, `<div class="abc-music abc-music--error">`: a heading, the ABC coloured in a `<pre>`, and
 * abc2svg's messages with their lines and columns in the block's ABC.
 */
export function abcBlockHtml(abc: string, options: MarkdownItAbcMusicOptions = {}): string {
  return nodeBlockHtml(abc, resolveOptions(options));
}

/** `abcBlockHtml` with options already resolved, once per `md.use`. */
export function nodeBlockHtml(abc: string, resolved: ResolvedOptions): string {
  return blockHtml(drawResolved(abc, resolved), abc, resolved, serverPurifier());
}
