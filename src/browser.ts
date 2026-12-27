import createDOMPurify from "dompurify";
import type { MarkdownIt } from "markdown-it";
import type { Abc2svgGlobal } from "./engine/types.js";
import { ABC2SVG_MODULE, HEADING_MODULE_DIRECTIVE } from "./engine/version.js";
import { type MarkdownItAbcMusicOptions, type ResolvedOptions, resolveOptions, WORDS } from "./options.js";
import { installAbcMusic } from "./plugin.js";
import {
  type AbcBlockDrawing,
  blockHtml,
  blockText,
  drawBlockText,
  escapeHtml,
  failedDrawing,
  moduleScanText,
} from "./render.js";
import { VENDOR_FILES } from "./vendorFiles.js";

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

interface PageAbc2svg {
  abc2svg?: Abc2svgGlobal;
}

/** abc2svg once loaded, the load in progress, and the module scripts still on their way. */
let engine: Abc2svgGlobal | null = null;
let engineLoad: Promise<Abc2svgGlobal> | null = null;
let base: string | null = null;
const inFlight = new Set<Promise<void>>();

/** The address of a vendored file: under the page's `abc2svgUrl`, else where the bundler or the import map put it. */
function fileUrl(file: string): string {
  if (base !== null) {
    return new URL(file, base.endsWith("/") ? base : `${base}/`).href;
  }
  const url = VENDOR_FILES[file];
  if (!url) {
    throw new Error(`${file} is not a vendored abc2svg file`);
  }
  return url().href;
}

function pageWindow(): Window & typeof globalThis {
  return document.defaultView ?? window;
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`${src} could not be loaded`));
    document.head.append(script);
  });
}

/**
 * The modules `text`'s `%%` directives need; resolves once every module script on its way has run. abc2svg keeps a
 * single relay for all pending loads (the last caller's), so completion is read from the scripts this package
 * started (`inFlight`), never from the relay.
 */
async function loadModules(loaded: Abc2svgGlobal, text: string): Promise<void> {
  loaded.modules.load(
    text,
    () => undefined,
    () => undefined,
  );
  while (inFlight.size > 0) {
    await Promise.all([...inFlight]);
  }
}

function install(loaded: Abc2svgGlobal): Abc2svgGlobal {
  loaded.loadjs = (file, relay, onerror) => {
    // A vendored module by its bare name only, never a path (`%%loadjs ../../x.js`).
    if (!(ABC2SVG_MODULE.test(file) && file in VENDOR_FILES)) {
      onerror?.(file);
      return;
    }
    const load = loadScript(fileUrl(file)).then(relay, () => onerror?.(file));
    inFlight.add(load);
    void load.finally(() => inFlight.delete(load));
  };
  return loaded;
}

/**
 * Loads abc2svg into the page, once: its core and the tune-heading module every block uses. Later calls return the
 * same promise; the first `abc2svgUrl` given wins. A page that already loaded abc2svg itself (`window.abc2svg`)
 * keeps that copy, and its drawings follow that version. Rejects when the script cannot be fetched; a later call
 * tries again.
 */
export function loadAbc2svg(options: { readonly abc2svgUrl?: string | null } = {}): Promise<void> {
  if (!engineLoad) {
    base = options.abc2svgUrl ?? null;
    // The window the scripts run in: the document's own (also under test harnesses that copy a window's globals).
    const page = pageWindow() as unknown as PageAbc2svg;
    const core = page.abc2svg?.Abc ? Promise.resolve() : loadScript(fileUrl("abc2svg-1.js"));
    engineLoad = core.then(async () => {
      if (!page.abc2svg?.Abc) {
        throw new Error("abc2svg-1.js defined no abc2svg global");
      }
      const loaded = install(page.abc2svg);
      await loadModules(loaded, HEADING_MODULE_DIRECTIVE);
      engine = loaded;
      return loaded;
    });
    engineLoad.catch(() => {
      engineLoad = null;
      base = null;
    });
  }
  return engineLoad.then(() => undefined);
}

/** True once abc2svg is loaded: blocks rendered from now on are drawn at once unless they need another module. */
export const isAbc2svgLoaded = (): boolean => engine !== null;

let purifier: ReturnType<typeof createDOMPurify> | null = null;

/** DOMPurify on the page's own window. */
function pagePurifier(): ReturnType<typeof createDOMPurify> {
  purifier ??= createDOMPurify(pageWindow());
  return purifier;
}

/** Options per `md.use`, so a placeholder is drawn with the options of the instance that wrote it. */
const instances = new Map<string, ResolvedOptions>();
let lastInstance = 0;
const PENDING = "abc-music--pending";

function pendingHtml(abc: string, instance: string): string {
  return `<div class="abc-music ${PENDING}" data-abc-music="${instance}" aria-busy="true"><pre>${escapeHtml(abc)}</pre></div>\n`;
}

/** The block drawn now when abc2svg and every module it needs are here, else a placeholder (and the load started). */
function renderBlock(abc: string, options: ResolvedOptions, instance: string): string {
  if (engine) {
    const text = blockText(abc, options);
    if (
      inFlight.size === 0 &&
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
 * Each is replaced by its drawing, or by the error block when abc2svg could not be loaded. Safe to call again, and
 * on a root with no placeholder.
 */
export async function drawPending(root: ParentNode = document): Promise<number> {
  const blocks = [...root.querySelectorAll<HTMLElement>(`.${PENDING}`)];
  let drawn = 0;
  for (const block of blocks) {
    const options = instances.get(block.dataset.abcMusic ?? "") ?? resolveOptions();
    const abc = block.querySelector("pre")?.textContent ?? "";
    let drawing: AbcBlockDrawing;
    try {
      await loadAbc2svg(options);
      const loaded = engine as Abc2svgGlobal;
      const text = blockText(abc, options);
      await loadModules(loaded, moduleScanText(text));
      drawing = drawBlockText(loaded, text, abc, options);
    } catch {
      drawing = failedDrawing(WORDS[options.lang].notLoaded);
    }
    if (block.isConnected) {
      block.outerHTML = blockHtml(drawing, abc, options, pagePurifier());
      drawn += 1;
    }
  }
  return drawn;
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
export { markdownItAbcMusic };
