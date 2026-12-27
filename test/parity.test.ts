import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { abc2svgWarning } from "../src/engine/warnings.js";
import { drawAbcBlock } from "../src/nodeRender.js";
import { renderMarkdown } from "./helpers.js";

/**
 * The package draws a block exactly as AbcMusicStudio does. Each fixture's expected output was written by the app's
 * own code (`drawAbcBlock` and `renderMarkdown` of its `src/lib/server/`), run from the app's checkout: the exact
 * drawing (`<id>.drawing.json`) and the cleaned HTML of the block (`<id>.html`). See tools/parity/README.md.
 *
 * The app's blocks have no "Open in AbcMusicStudio" link, so the HTML is compared with the link turned off, and the
 * default output is the same HTML with only the link added inside the block, after the drawing.
 *
 * A block that fails to draw differs on purpose since phase 3: its messages are placed in the block's own ABC (the
 * app gives abc2svg's lines in the text with its directives in front, and the place written into the message), and its
 * HTML is the coloured failed block (test/failedBlock.test.ts). The app's message texts are still the package's.
 */
const FIXTURES = new URL("./fixtures/parity/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, FIXTURES), "utf8");
const IDS = readdirSync(FIXTURES)
  .filter((name) => name.endsWith(".abc"))
  .map((name) => name.slice(0, -".abc".length));
const markdownOf = (abc: string) => `:::abc\n${abc.endsWith("\n") ? abc : `${abc}\n`}:::\n`;
const LINK =
  /^<p class="abc-music__open"><a href="https:\/\/www\.abcmusicstudio\.org\/(?:learn#t=[\w-]+|abc-check)" target="_blank" rel="noopener">Open in AbcMusicStudio<\/a><\/p>$/;

describe("parity with AbcMusicStudio", () => {
  const DRAWN = IDS.filter((id) => JSON.parse(read(`${id}.drawing.json`)).kind === "drawn");
  const FAILED = IDS.filter((id) => !DRAWN.includes(id));

  it("has fixtures that draw and fixtures that fail", () => {
    expect(DRAWN.length).toBeGreaterThanOrEqual(8);
    expect(FAILED.length).toBeGreaterThanOrEqual(2);
  });

  it.each(DRAWN)("draws %s as the app does", (id) => {
    expect(drawAbcBlock(read(`${id}.abc`))).toEqual(JSON.parse(read(`${id}.drawing.json`)));
  });

  it.each(FAILED)("fails %s as the app does, with the same message texts", (id) => {
    const app = JSON.parse(read(`${id}.drawing.json`)) as { messages: { message: string }[] };
    const drawing = drawAbcBlock(read(`${id}.abc`));
    expect(drawing.kind).toBe("failed");
    expect(drawing.kind === "failed" ? drawing.messages.map((m) => m.message) : []).toEqual(
      app.messages.map((m) => abc2svgWarning(m.message, null, null).message),
    );
  });

  it.each(DRAWN)("renders %s to the app's HTML, link off", (id) => {
    expect(renderMarkdown(markdownOf(read(`${id}.abc`)), { openInApp: false })).toBe(read(`${id}.html`));
  });

  it.each(FAILED)("renders failed %s as the coloured block, with no link", async (id) => {
    const html = renderMarkdown(markdownOf(read(`${id}.abc`)));
    // The package's own output, which the browser test compares its own with.
    await expect(html).toMatchFileSnapshot(`./fixtures/failed/${id}.html`);
    expect(html).toMatch(/^<div class="abc-music abc-music--error"><style>/);
    expect(html).toContain('<pre class="abc-music__source">');
    expect(html).not.toContain("abc-music__open");
    expect(html).toBe(renderMarkdown(markdownOf(read(`${id}.abc`)), { openInApp: false }));
  });

  it.each(DRAWN)("renders %s to the app's HTML plus the link only, by default", (id) => {
    const expected = read(`${id}.html`);
    const html = renderMarkdown(markdownOf(read(`${id}.abc`)));
    const end = expected.lastIndexOf("</div>");
    expect(html.slice(0, end)).toBe(expected.slice(0, end));
    expect(html.slice(html.lastIndexOf("</div>"))).toBe(expected.slice(end));
    expect(html.slice(end, html.lastIndexOf("</div>"))).toMatch(LINK);
  });
});
