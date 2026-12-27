import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import type { Abc2svgGlobal } from "./types.js";
import { ABC2SVG_MODULE, HEADING_MODULE_DIRECTIVE } from "./version.js";

export { ABC2SVG_MODULE, ABC2SVG_VERSION, HEADING_MODULE_DIRECTIVE } from "./version.js";

/**
 * abc2svg in Node: the vendored script (`vendor/abc2svg/`, unmodified, LGPL-3.0-or-later) run in a `node:vm`
 * context of its own, with no `document`, so it measures text with its built-in width tables. Nothing is set on
 * Node's `globalThis`. Its `%%` modules load synchronously from the same folder, by bare file name only.
 *
 * The folder sits two levels above this module, in the source tree (`src/engine/`) and in the build (`dist/engine/`)
 * alike.
 */

/** The folder holding `abc2svg-1.js` and its modules. */
export function abc2svgFolder(): string {
  const dir = fileURLToPath(new URL("../../vendor/abc2svg/", import.meta.url));
  if (!existsSync(`${dir}abc2svg-1.js`)) {
    throw new Error(`abc2svg-1.js not found in ${dir}`);
  }
  return dir;
}

let engine: Abc2svgGlobal | null = null;

/** abc2svg, loaded once per process into a context of its own. */
export function nodeAbc2svg(): Abc2svgGlobal {
  if (engine) {
    return engine;
  }
  const dir = abc2svgFolder();
  // No code from strings: abc2svg's `js_inject` eval is unreachable once script directives are removed, and stays
  // so here. node:vm is no sandbox, so this is defence in depth, not the guard.
  const context = createContext({}, { codeGeneration: { strings: false, wasm: false } });
  runInContext(`${readFileSync(`${dir}abc2svg-1.js`, "utf8")}\n;this.abc2svg = abc2svg;`, context);
  const loaded = (context as { abc2svg?: Abc2svgGlobal }).abc2svg;
  if (!loaded) {
    throw new Error("abc2svg-1.js defined no abc2svg global");
  }
  loaded.loadjs = (file, relay, onerror) => {
    // A vendored module by its bare name only, never a path (`%%loadjs ../../x.js`).
    if (!(ABC2SVG_MODULE.test(file) && existsSync(`${dir}${file}`))) {
      onerror?.(file);
      return;
    }
    try {
      runInContext(readFileSync(`${dir}${file}`, "utf8"), context);
    } catch {
      onerror?.(file);
      return;
    }
    relay();
  };
  // The tunhd module, which every drawing's heading uses (titleHeading.ts).
  loaded.modules.load(
    HEADING_MODULE_DIRECTIVE,
    () => undefined,
    () => undefined,
  );
  engine = loaded;
  return loaded;
}
