import type { MarkdownIt } from "markdown-it";
import { nodeBlockHtml } from "./nodeRender.js";
import { type MarkdownItAbcMusicOptions, resolveOptions } from "./options.js";
import { installAbcMusic } from "./plugin.js";

/**
 * The markdown-it plugin: `:::abc` blocks (a line starting `:::abc`, the ABC, a line `:::`; or `text :::abc`, or
 * `:::abc <ABC> :::` on one line) drawn as SVG by abc2svg. This is the Node entry; bundlers that read the `browser`
 * export condition get `browser.ts`, with the same default export.
 *
 * ```ts
 * const md = new MarkdownIt().use(markdownItAbcMusic, { openInApp: false });
 * ```
 */
export default function markdownItAbcMusic(md: MarkdownIt, options: MarkdownItAbcMusicOptions = {}): void {
  const resolved = resolveOptions(options);
  installAbcMusic(md, (abc) => nodeBlockHtml(abc, resolved));
}

export { ABC_BLOCK, abcBlockRule, abcBlockTune, oneLineAbc } from "./abcBlock.js";
export { hasScriptDirectives, withoutScriptDirectives } from "./engine/scriptDirectives.js";
export { ABC2SVG_VERSION } from "./engine/version.js";
export type { AbcBlockMessage } from "./engine/warnings.js";
export { colouredAbcHtml, FAILED_BLOCK_CSS } from "./failedBlock.js";
export { abcBlockHtml, cleanSvg, drawAbcBlock } from "./nodeRender.js";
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
