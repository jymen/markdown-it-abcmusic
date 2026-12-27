import type { MarkdownIt } from "markdown-it";
import { ABC_BLOCK, abcBlockRule } from "./abcBlock.js";

/** The rule and its renderer: `abc_block` tokens drawn by `renderBlock`, the environment's own. */
export function installAbcMusic(md: MarkdownIt, renderBlock: (abc: string) => string): void {
  abcBlockRule(md);
  md.renderer.rules[ABC_BLOCK] = (tokens, idx) => renderBlock(tokens[idx]?.content ?? "");
}
