import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./helpers.js";

/** markdown-it-abcmusic 0.0.x set Node's `window`, `document`, `HTMLElement` and `SVGElement`; 1.x sets nothing. */
const NAMES = ["window", "document", "HTMLElement", "SVGElement", "abc2svg", "DOMPurify", "navigator"] as const;

describe("no globals", () => {
  it("leaves globalThis as it found it, after drawing and cleaning blocks", () => {
    const before = new Map(NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]));
    const keys = new Set(Object.getOwnPropertyNames(globalThis));
    const html = renderMarkdown(
      ":::abc\nX:1\nT:Scale\nM:4/4\nL:1/8\nK:C\nCDEF GABc|\n:::\n\ntext :::abc K:G GABc dedB| :::\n\n:::abc\nno tune\n:::\n",
    );
    expect(html).toContain("<svg");
    expect(html).toContain("abc-music--error");
    for (const name of NAMES) {
      expect((globalThis as Record<string, unknown>)[name], name).toBe(before.get(name));
    }
    for (const name of ["window", "document", "HTMLElement", "SVGElement"]) {
      expect((globalThis as Record<string, unknown>)[name], name).toBeUndefined();
    }
    expect(Object.getOwnPropertyNames(globalThis).filter((name) => !keys.has(name))).toEqual([]);
  });
});
