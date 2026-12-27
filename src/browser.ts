import type { MarkdownIt } from "markdown-it";
import { drawBlockHtml, loadAbc2svg, loadedEngine, modulesSettled, pagePurifier } from "./browserEngine.js";
import { BLOCK_CLASS } from "./interactiveMarkup.js";
import { type MarkdownItAbcMusicOptions, type ResolvedOptions, resolveOptions } from "./options.js";
import { installAbcMusic } from "./plugin.js";
import { blockHtml, blockText, drawBlockText, escapeHtml, moduleScanText } from "./render.js";

/**
 * The browser entry, the one bundlers pick through the `browser` export condition. Same default export and options
 * as in Node; the drawing and the cleaning are the same code (render.ts), so a block is the same SVG.
 *
 * abc2svg is loaded once per page, on demand, with `<script>` elements from its unmodified vendored files (never
 * bundled into this package's JavaScript: abc2svg is LGPL). markdown-it renders synchronously and loading is not,
 * so a block rendered before abc2svg (or a module it needs) has arrived is written as a placeholder,
 * `<div class="abc-music abc-music--pending">` holding the ABC in a `<pre>`, and `drawPending(root)` draws the
 * placeholders once the page has inserted the HTML. A page that awaits `loadAbc2svg()` first gets drawings straight
 * from `md.render`, except for blocks that ask for one of abc2svg's other modules (`%%MIDI`, `%%grid`…).
 *
 * The script defines abc2svg's own globals on the page (`abc2svg`, `Abc`), as abc2svg always does in a browser.
 * abc2svg is never given `abc2svg.el`, so it measures text with its own width tables, as in Node, and writes no
 * stylesheet into the page's head.
 */

/** True once abc2svg is loaded: blocks rendered from now on are drawn at once unless they need another module. */
export const isAbc2svgLoaded = (): boolean => loadedEngine() !== null;

/** Options per `md.use`, so a placeholder is drawn with the options of the instance that wrote it. */
const instances = new Map<string, ResolvedOptions>();
let lastInstance = 0;
const PENDING = "abc-music--pending";

function pendingHtml(abc: string, instance: string): string {
  return `<div class="abc-music ${PENDING}" data-abc-music="${instance}" aria-busy="true"><pre>${escapeHtml(abc)}</pre></div>\n`;
}

/** The block drawn now when abc2svg and every module it needs are here, else a placeholder (and the load started). */
function renderBlock(abc: string, options: ResolvedOptions, instance: string): string {
  const engine = loadedEngine();
  if (engine) {
    const text = blockText(abc, options);
    if (
      modulesSettled() &&
      engine.modules.load(
        moduleScanText(text),
        () => undefined,
        () => undefined,
      )
    ) {
      return blockHtml(drawBlockText(engine, text, abc, options), abc, options, pagePurifier());
    }
  } else {
    loadAbc2svg(options).catch(() => undefined);
  }
  return pendingHtml(abc, instance);
}

/**
 * Draws every placeholder under `root` (default: the whole document), in order; resolves to how many were drawn.
 * Each is replaced by its drawing, or by the error block when abc2svg could not be loaded. Then activates the live
 * and Play blocks under `root` (`activate`). Safe to call again, and on a root with no placeholder.
 */
export async function drawPending(root: ParentNode = document): Promise<number> {
  const blocks = [...root.querySelectorAll<HTMLElement>(`.${PENDING}`)];
  let drawn = 0;
  for (const block of blocks) {
    const options = instances.get(block.dataset.abcMusic ?? "") ?? resolveOptions();
    const abc = block.querySelector("pre")?.textContent ?? "";
    const { html } = await drawBlockHtml(abc, options);
    if (block.isConnected) {
      block.outerHTML = html;
      drawn += 1;
    }
  }
  await activate(root);
  return drawn;
}

/**
 * Gives the live and Play blocks under `root` (default: the whole document) their behaviour: the blocks written with
 * `live` or `play` on, by `md.render` in this page or in Node. Their buttons are hidden until then. The code for it
 * is loaded only when such a block is there; resolves to how many blocks were activated. Safe to call again.
 * `abc2svgUrl` is where abc2svg's files are fetched from when this is the first call to load them.
 */
export async function activate(
  root: ParentNode = document,
  options: { readonly abc2svgUrl?: string } = {},
): Promise<number> {
  const blocks = [...root.querySelectorAll<HTMLElement>(`.${BLOCK_CLASS}:not([data-abc-music-active])`)];
  if (blocks.length === 0) {
    return 0;
  }
  const { attachBlock } = await import("./interactive.js");
  let attached = 0;
  for (const block of blocks) {
    if (attachBlock(block, options.abc2svgUrl ?? null)) {
      attached += 1;
    }
  }
  return attached;
}

/**
 * The markdown-it plugin, in the browser. Blocks are drawn during `md.render` once abc2svg is loaded; before that
 * they are placeholders for `drawPending`:
 *
 * ```ts
 * const md = new MarkdownIt().use(markdownItAbcMusic);
 * await loadAbc2svg();            // optional: blocks then draw in md.render
 * element.innerHTML = md.render(text);
 * await drawPending(element);      // draws what md.render could not
 * ```
 */
export default function markdownItAbcMusic(md: MarkdownIt, options: MarkdownItAbcMusicOptions = {}): void {
  const resolved = resolveOptions(options);
  lastInstance += 1;
  const instance = String(lastInstance);
  instances.set(instance, resolved);
  installAbcMusic(md, (abc) => renderBlock(abc, resolved, instance));
}

export { ABC_BLOCK, abcBlockRule, abcBlockTune, oneLineAbc } from "./abcBlock.js";
export { hasScriptDirectives, withoutScriptDirectives } from "./engine/scriptDirectives.js";
export { ABC2SVG_VERSION } from "./engine/version.js";
export type { AbcBlockMessage } from "./engine/warnings.js";
export { colouredAbcHtml, FAILED_BLOCK_CSS } from "./failedBlock.js";
export { openInAppUrl } from "./openInApp.js";
export {
  type AbcMusicFonts,
  type AbcMusicLang,
  DEFAULT_STAFF_WIDTH,
  type FontFamily,
  type MarkdownItAbcMusicOptions,
} from "./options.js";
export type { AbcBlockDrawing } from "./render.js";
export { loadAbc2svg, markdownItAbcMusic };
