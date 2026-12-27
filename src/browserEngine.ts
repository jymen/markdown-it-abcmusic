import createDOMPurify from "dompurify";
import type { Abc2svgGlobal } from "./engine/types.js";
import { ABC2SVG_MODULE, HEADING_MODULE_DIRECTIVE } from "./engine/version.js";
import { type ResolvedOptions, WORDS } from "./options.js";
import { type AbcBlockDrawing, blockHtml, blockText, drawBlockText, failedDrawing, moduleScanText } from "./render.js";
import { VENDOR_FILES } from "./vendorFiles.js";

/**
 * abc2svg in the page, shared by the browser entry, live mode and the player: loaded once, on demand, with `<script>`
 * elements from its unmodified vendored files (never bundled into this package's JavaScript: abc2svg is LGPL).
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
/** Files beyond abc2svg's modules that `abc2svg.loadjs` may fetch: the sound font, once the player registers it. */
let extraFiles: Readonly<Record<string, () => URL>> = {};

/** The address of a vendored file: under the page's `abc2svgUrl`, else where the bundler or the import map put it. */
export function fileUrl(file: string): string {
  if (base !== null) {
    return new URL(file, base.endsWith("/") ? base : `${base}/`).href;
  }
  const url = VENDOR_FILES[file] ?? extraFiles[file];
  if (!url) {
    throw new Error(`${file} is not a vendored abc2svg file`);
  }
  return url().href;
}

export function pageWindow(): Window & typeof globalThis {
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

/** Loads one more vendored script (the player), once per page; a failed load is tried again on the next call. */
const scriptLoads = new Map<string, Promise<void>>();
export function loadVendorScript(file: string, files: Readonly<Record<string, () => URL>>): Promise<void> {
  extraFiles = { ...extraFiles, ...files };
  let load = scriptLoads.get(file);
  if (!load) {
    load = loadScript(fileUrl(file));
    load.catch(() => scriptLoads.delete(file));
    scriptLoads.set(file, load);
  }
  return load;
}

/**
 * The modules `text`'s `%%` directives need; resolves once every module script on its way has run. abc2svg keeps a
 * single relay for all pending loads (the last caller's), so completion is read from the scripts this package
 * started (`inFlight`), never from the relay.
 */
export async function loadModules(loaded: Abc2svgGlobal, text: string): Promise<void> {
  loaded.modules.load(
    text,
    () => undefined,
    () => undefined,
  );
  while (inFlight.size > 0) {
    await Promise.all([...inFlight]);
  }
}

/** A module by its bare name (`ambitus-1.js`), or a sound font file once the player is here (`Scc1t2/0.js`). */
const SOUND_FONT_FILE = /^Scc1t2\/\d{1,5}\.js$/;
const loadable = (file: string): boolean =>
  (ABC2SVG_MODULE.test(file) && file in VENDOR_FILES) || (SOUND_FONT_FILE.test(file) && file in extraFiles);

function install(loaded: Abc2svgGlobal): Abc2svgGlobal {
  loaded.loadjs = (file, relay, onerror) => {
    // Never a path a score or a module names (`%%loadjs ../../x.js`, a `%%soundfont` address).
    if (!loadable(file)) {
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
  return loadEngine(options).then(() => undefined);
}

/** `loadAbc2svg`, resolving to abc2svg itself. */
export function loadEngine(options: { readonly abc2svgUrl?: string | null } = {}): Promise<Abc2svgGlobal> {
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
  return engineLoad;
}

/** abc2svg when loaded, else null. */
export const loadedEngine = (): Abc2svgGlobal | null => engine;

/** True when no module script is on its way. */
export const modulesSettled = (): boolean => inFlight.size === 0;

let purifier: ReturnType<typeof createDOMPurify> | null = null;

/** DOMPurify on the page's own window. */
export function pagePurifier(): ReturnType<typeof createDOMPurify> {
  purifier ??= createDOMPurify(pageWindow());
  return purifier;
}

/** A block's HTML, and whether it is a drawing. */
export interface DrawnBlockHtml {
  readonly html: string;
  readonly drawn: boolean;
}

/**
 * One block's HTML once abc2svg and the modules its text needs are loaded: the drawing, the failed block, or the
 * error block when abc2svg could not be loaded. Script directives are removed and the SVG cleaned, as always. `wrap`
 * false leaves out the live and Play wrapper (`blockHtml`).
 */
export async function drawBlockHtml(abc: string, options: ResolvedOptions, wrap = true): Promise<DrawnBlockHtml> {
  let drawing: AbcBlockDrawing;
  try {
    const loaded = await loadEngine(options);
    const text = blockText(abc, options);
    await loadModules(loaded, moduleScanText(text));
    drawing = drawBlockText(loaded, text, abc, options);
  } catch {
    drawing = failedDrawing(WORDS[options.lang].notLoaded);
  }
  return { html: blockHtml(drawing, abc, options, pagePurifier(), wrap), drawn: drawing.kind === "drawn" };
}
