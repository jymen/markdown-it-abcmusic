import MarkdownIt from "markdown-it";
import markdownItAbcMusic, { type MarkdownItAbcMusicOptions } from "../src/index.js";

/**
 * The two markdown-it set-ups AbcMusicStudio renders with (its `src/lib/server/markdown.ts`, without the plugins
 * that have nothing to do with ABC): raw HTML allowed, for text the site ships; raw HTML shown as text, for text a
 * user writes.
 */
const build = (html: boolean, options?: MarkdownItAbcMusicOptions) =>
  new MarkdownIt({ html, linkify: true, typographer: true }).use(markdownItAbcMusic, options);

const trusted = build(true);
const user = build(false);

export const renderMarkdown = (text: string, options?: MarkdownItAbcMusicOptions): string =>
  (options ? build(true, options) : trusted).render(text);
export const renderUserMarkdown = (text: string, options?: MarkdownItAbcMusicOptions): string =>
  (options ? build(false, options) : user).render(text);

/** The drawn block's HTML without its "Open in AbcMusicStudio" link. */
export const withoutLink = (html: string): string => html.replace(/<p class="abc-music__open">.*?<\/p>/g, "");
