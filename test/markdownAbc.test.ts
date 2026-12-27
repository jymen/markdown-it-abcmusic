import { describe, expect, it } from "vitest";
import { oneLineAbc } from "../src/abcBlock.js";
import { drawAbcBlock } from "../src/nodeRender.js";
import { renderMarkdown } from "./helpers.js";

const SCALE = "X:1\nT:Scale\nM:4/4\nL:1/8\nK:C\nCDEF GABc|\n";
const OPENS_WITH_SCALE = /^<p>Before<\/p>\n<div class="abc-music"><svg/;
const OPENS_AFTER_TEXT = /^<p>un extrait :<\/p>\n<div class="abc-music"><svg/;
const OPENS_AFTER_PARAGRAPHS = /^<p>Intro line<\/p>\n<p>un extrait :<\/p>\n<div class="abc-music"><svg/;
const SCRIPT = /<script/i;
const MARKUP = /<script|<img/i;
const FONT_CLASS = /\bf\d+-\w+/g;
const PAGE_CLASS = /-d\d+$/;
const block = (abc: string) => `:::abc\n${abc}:::\n`;

describe(":::abc blocks", () => {
  it("draws a scale as SVG", () => {
    const html = renderMarkdown(`Before\n\n${block(SCALE)}\nAfter\n`);
    expect(html).toMatch(OPENS_WITH_SCALE);
    expect(html).toContain("<p>After</p>");
    expect(html).not.toContain("abc-music--error");
  });

  it("draws two blocks in one text", () => {
    const html = renderMarkdown(`${block(SCALE)}\ntext\n\n${block(SCALE.replace("Scale", "Second"))}`);
    expect(html.match(/<div class="abc-music">/g)).toHaveLength(2);
    expect(html).toContain("Second");
  });

  it("leaves an unclosed block as text", () => {
    const html = renderMarkdown(":::abc\nX:1\nK:C\nCDE\n");
    expect(html).not.toContain("abc-music");
    expect(html).not.toContain("<svg");
    expect(html).toContain(":::abc");
  });

  it.each([
    ["%%beginjs", "%%beginjs\nglobalThis.ran = true;\n%%endjs\n"],
    ["%%beginsvg with a script", '%%beginsvg\n<script>globalThis.ran = true;</script><g id="evil"/>\n%%endsvg\n'],
    ["%%loadjs with a path", "%%loadjs ../x.js\n"],
  ])("runs and writes no code from %s", (_, directive) => {
    const html = renderMarkdown(block(`${directive}${SCALE}`));
    expect(html).toContain('<div class="abc-music"><svg');
    expect(html).not.toMatch(SCRIPT);
    expect(html).not.toContain("evil");
    expect((globalThis as { ran?: boolean }).ran).toBeUndefined();
  });

  it("escapes markup written in the tune's text", () => {
    const html = renderMarkdown(block('X:1\nT:<script>x()</script>\nK:C\n"<img src=x onerror=y()>"C D E|\n'));
    expect(html).not.toMatch(MARKUP);
  });

  it("shows a block that draws nothing as its ABC, escaped, and abc2svg's messages", () => {
    expect(drawAbcBlock("X:1\nK:C\n").kind).toBe("failed");
    const broken = drawAbcBlock("no tune <b>here</b>");
    expect(broken.kind).toBe("failed");
    const html = renderMarkdown(block("no tune <b>here</b>\n"));
    expect(html).toContain('<div class="abc-music abc-music--error">');
    expect(html).toContain("o tune &lt;b&gt;here&lt;/b&gt;</span>");
    expect(html).not.toContain("<b>");
    expect(html).toContain('<li class="abc-music__message">');
  });

  it("draws a tune written without an X: line", () => {
    expect(drawAbcBlock("M:2/4\nL:1/8\nK:G\nGA Bc|dB A2|").kind).toBe("drawn");
  });

  it("names its font classes after its text, never as the page's own drawings", () => {
    const classes = (abc: string) => {
      const drawing = drawAbcBlock(abc);
      return drawing.kind === "drawn" ? new Set(drawing.svg.match(FONT_CLASS) ?? []) : new Set<string>();
    };
    const scale = classes(SCALE);
    const other = classes(SCALE.replace("Scale", "Other"));
    expect(scale.size).toBeGreaterThan(0);
    expect([...scale].every((name) => PAGE_CLASS.test(name))).toBe(false);
    expect([...scale].some((name) => other.has(name))).toBe(false);
    expect(classes(SCALE)).toEqual(scale);
  });

  it("draws no empty band above the music", () => {
    const drawing = drawAbcBlock("M:2/4\nL:1/8\nK:G\nGA Bc|dB A2|");
    const first = drawing.kind === "drawn" ? drawing.svg.slice(0, drawing.svg.indexOf("</svg>")) : "";
    expect(first).toContain("<path");
  });

  it("leaves no browser globals behind", () => {
    renderMarkdown(block(SCALE));
    expect((globalThis as { window?: unknown }).window).toBeUndefined();
    expect((globalThis as { document?: unknown }).document).toBeUndefined();
  });
});

describe("one-line :::abc blocks", () => {
  it.each([
    ["K:G GABc dedB|", "K:G\nGABc dedB|"],
    ["X:1 T:My tune M:6/8 L:1/8 K:D dor DEF GAB|", "X:1\nT:My tune\nM:6/8\nL:1/8\nK:D dor\nDEF GAB|"],
    ["M:4/4 K:Gmaj G2 B2|", "M:4/4\nK:Gmaj\nG2 B2|"],
    ["K: Am clef=bass A,B,C|", "K:Am clef=bass\nA,B,C|"],
    ["L:1/8 K:D =c2 dd|", "L:1/8\nK:D\n=c2 dd|"],
    ["K:G", "K:G"],
    ["M:3/4 L:1/8 C2 E2 G2|", "M:3/4\nL:1/8\nK:C\nC2 E2 G2|"],
    ["GABc dedB|", "K:C\nGABc dedB|"],
  ])("sets %s back on lines", (abc, lines) => {
    expect(oneLineAbc(abc)).toBe(lines);
  });

  it("draws a one-line block, the text before it a paragraph", () => {
    const html = renderMarkdown("un extrait : :::abc K:G GABc dedB| :::\n");
    expect(html).toMatch(OPENS_AFTER_TEXT);
    expect(html).not.toContain(":::");
  });

  it("draws a block opened after text, and ends the paragraph above it", () => {
    const html = renderMarkdown("Intro line\nun extrait : :::abc\nM:2/4\nL:1/8\nK:G\nGA Bc|dB A2|\n:::\nAfter\n");
    expect(html).toMatch(OPENS_AFTER_PARAGRAPHS);
    expect(html).toContain("<p>After</p>");
  });

  it.each([
    ["no closing ::: on the line", ":::abc K:G GABc dedB|\n"],
    ["text after the closing :::", ":::abc K:G GABc ::: and more\n"],
    ["an empty one-line block", "see :::abc :::\n"],
    ["`:::abc` quoted in prose", "write `:::abc` then\n\n:::\n"],
    ["`:::abc` glued to a word", "word:::abc K:G G| :::\n"],
  ])("leaves %s as text", (_, text) => {
    const html = renderMarkdown(text);
    expect(html).not.toContain("abc-music");
  });
});
