import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { sha1Hex } from "../src/engine/sha1.js";
import { drawAbcBlock } from "../src/nodeRender.js";
import { openInAppUrl, storedDeflateRaw } from "../src/openInApp.js";
import { fontSpec, resolveOptions } from "../src/options.js";
import { SOUND_FILES } from "../src/soundFiles.js";
import { VENDOR_FILES } from "../src/vendorFiles.js";
import { renderMarkdown, withoutLink } from "./helpers.js";

const TUNE = 'X:1\nT:Options\nC:Someone\nM:4/4\nL:1/8\nK:G\n"G"GABc "D7"dedB|"Em"e2 d2 "C"c2 B2|\n';
const block = (abc: string) => `:::abc\n${abc}:::\n`;
const svgOf = (abc: string, options = {}) => {
  const drawing = drawAbcBlock(abc, options);
  if (drawing.kind !== "drawn") {
    throw new Error(JSON.stringify(drawing.messages));
  }
  return drawing.svg;
};
const chords = (svg: string) => [...svg.matchAll(/<text class="f\d+-\w+"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const staffGap = (svg: string) => {
  // abc2svg draws a staff as one path of five lines; the first two `m` steps give the line spacing.
  const scale = /<g[^>]*transform="[^"]*scale\(([\d.]+)\)/.exec(svg)?.[1];
  return Number(scale ?? 1);
};

const linkOf = (html: string) => /<p class="abc-music__open"><a href="([^"]+)"/.exec(html)?.[1] ?? "";

/** What the app's /learn page reads from a `#t=` fragment (its src/lib/learn/fragment.ts). */
function learnFragment(url: string): unknown {
  const encoded = new URLSearchParams(new URL(url).hash.slice(1)).get("t") ?? "";
  const bytes = Buffer.from(encoded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return JSON.parse(inflateRawSync(bytes).toString("utf8"));
}

describe("options", () => {
  it("leaves the drawing as it was with every default given explicitly", () => {
    expect(svgOf(TUNE, { staffWidth: 740, scale: 1, transpose: 0, lang: "en", openInApp: true })).toBe(svgOf(TUNE));
  });

  it("staffWidth lays the music out at another width", () => {
    expect(svgOf(TUNE, { staffWidth: 400 })).toContain('width="430');
    expect(svgOf(TUNE)).toContain('width="770');
  });

  it("scale makes the music bigger inside the same width", () => {
    const normal = svgOf(TUNE);
    const big = svgOf(TUNE, { scale: 2 });
    expect(big).toContain('width="770');
    expect(staffGap(big)).toBeCloseTo(staffGap(normal) * 2, 3);
  });

  it("transpose moves notes and chord symbols through abc2svg, the ABC unchanged", () => {
    expect(chords(svgOf(TUNE))).toEqual(expect.arrayContaining(["G", "D7", "Em", "C"]));
    expect(chords(svgOf(TUNE, { transpose: 2 }))).toEqual(expect.arrayContaining(["A", "E7", "F♯m", "D"]));
    expect(chords(svgOf(TUNE, { transpose: -2 }))).toEqual(expect.arrayContaining(["F", "C7", "Dm", "B♭"]));
    // The link carries the tune as written.
    const html = renderMarkdown(block(TUNE), { transpose: 2 });
    // markdown-it gives a block's lines without the last line end.
    expect(learnFragment(linkOf(html))).toEqual({ abc: TUNE.trimEnd() });
  });

  it("transpose adds to a block's own %%transpose", () => {
    const own = TUNE.replace("K:G", "%%transpose 1\nK:G");
    expect(chords(svgOf(own, { transpose: 2 }))).toEqual(expect.arrayContaining(["B♭", "F7"]));
  });

  it("keeps message lines on the block's own lines when transposed", () => {
    const lines = (options = {}) => {
      const drawing = drawAbcBlock("X:1\nM:4/4\nL:1/8\nV:1 clef=zz\n", options);
      return drawing.kind === "failed" ? drawing.messages.map((m) => [m.line, m.column]) : [];
    };
    // The unknown clef, then the end of the text, both on the V: line.
    expect(lines()).toEqual([
      [4, 3],
      [4, 3],
    ]);
    expect(lines({ transpose: 3 })).toEqual(lines());
  });

  it("fonts name the text, chord and title faces, with fallbacks", () => {
    const svg = svgOf(TUNE, {
      fonts: { text: ["Gentium Book Plus", "serif"], chords: ["Segoe Print", "cursive"], title: "Lora bold" },
    });
    expect(svg).toContain('"Gentium Book Plus",serif');
    expect(svg).toContain('"Segoe Print",cursive');
    expect(svg).toMatch(/font:700 26\.0px Lora/);
    expect(svg).not.toContain("Satisfy");
    // A face left out keeps the app's.
    expect(svgOf(TUNE, { fonts: { text: "Georgia" } })).toContain("Satisfy");
  });

  it("refuses a font name that could carry a directive or a quote", () => {
    expect(() => resolveOptions({ fonts: { chords: "Satisfy 14\n%%beginjs" } })).toThrow(TypeError);
    expect(() => resolveOptions({ fonts: { text: ["Bad'Name"] } })).toThrow(TypeError);
    expect(() => resolveOptions({ fonts: { text: [] } })).toThrow(TypeError);
    expect(fontSpec(["Times New Roman", "serif"])).toBe('"Times New Roman",serif');
  });

  it.each([
    [{ scale: 0 }],
    [{ scale: 5 }],
    [{ staffWidth: Number.NaN }],
    [{ transpose: 1.5 }],
    [{ transpose: 40 }],
    [{ lang: "de" as "en" }],
  ])("refuses %o at md.use", (options) => {
    expect(() => renderMarkdown(block(TUNE), options)).toThrow(RangeError);
  });

  it("lang sets the package's own words", () => {
    const html = renderMarkdown(block(TUNE), { lang: "fr" });
    expect(html).toContain(">Ouvrir dans AbcMusicStudio</a>");
    expect(html).toContain('href="https://www.abcmusicstudio.org/fr/learn#t=');
    expect(renderMarkdown(block("X:1\nK:C\n"), { lang: "fr" })).toContain(
      '<li class="abc-music__message">aucune musique à dessiner</li>',
    );
    expect(renderMarkdown(block("X:1\nK:C\n"))).toContain('<li class="abc-music__message">nothing to draw</li>');
  });
});

describe("the Open in AbcMusicStudio link", () => {
  it("is under each drawn block by default, opening the tune on /learn", () => {
    const html = renderMarkdown(`${block(TUNE)}\n${block("X:1\nK:D\nDEFG|\n")}`);
    const hrefs = [...html.matchAll(/<p class="abc-music__open"><a href="([^"]+)" target="_blank" rel="noopener">/g)];
    expect(hrefs).toHaveLength(2);
    expect(learnFragment(hrefs[0]?.[1] ?? "")).toEqual({ abc: TUNE.trimEnd() });
    expect(learnFragment(hrefs[1]?.[1] ?? "")).toEqual({ abc: "X:1\nK:D\nDEFG|" });
  });

  it("carries a one-line block as the lines it was set back on", () => {
    const html = renderMarkdown("see :::abc K:G GABc dedB| :::\n");
    expect(learnFragment(linkOf(html))).toEqual({ abc: "K:G\nGABc dedB|" });
  });

  it("leaves script directives out of what it carries", () => {
    const html = renderMarkdown(block(`X:1\n%%beginjs\nalert(1)\n%%endjs\nK:C\nCDE|\n`));
    expect(JSON.stringify(learnFragment(linkOf(html)))).not.toMatch(/beginjs|alert/);
  });

  it("opens /abc-check for what /learn refuses: several tunes, no K: line, too long", () => {
    expect(openInAppUrl("X:1\nK:C\nC|\nX:2\nK:D\nD|\n", "en")).toBe("https://www.abcmusicstudio.org/abc-check");
    expect(openInAppUrl("CDE|\n", "fr")).toBe("https://www.abcmusicstudio.org/fr/abc-check");
    expect(openInAppUrl(`X:1\nK:C\n${"C".repeat(70000)}|\n`, "en")).toBe("https://www.abcmusicstudio.org/abc-check");
  });

  it("is never on a block that drew nothing, and openInApp: false removes it", () => {
    expect(renderMarkdown(block("no tune\n"))).not.toContain("abc-music__open");
    const off = renderMarkdown(block(TUNE), { openInApp: false });
    expect(off).not.toContain("abc-music__open");
    expect(off).toBe(withoutLink(renderMarkdown(block(TUNE))));
  });

  it("is the same in every reader the browser has: stored deflate blocks, also past 64 KB", async () => {
    const big = new Uint8Array(150000).map((_, i) => i % 251);
    expect(Buffer.compare(inflateRawSync(storedDeflateRaw(big)), Buffer.from(big))).toBe(0);
    expect(inflateRawSync(storedDeflateRaw(new Uint8Array())).length).toBe(0);
    const stream = new Blob([storedDeflateRaw(big)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    expect(new Uint8Array(await new Response(stream).arrayBuffer())).toEqual(big);
  });
});

describe("internals the browser shares", () => {
  it.each(["", "abc", "Ré ♯ 𝄞", "x".repeat(1000)])("sha1Hex(%j) is node:crypto's", (text) => {
    expect(sha1Hex(text)).toBe(createHash("sha1").update(text).digest("hex"));
  });

  it("lists every vendored script, each at an address that exists: the modules, and the player with its font", () => {
    const folder = new URL("../vendor/abc2svg/", import.meta.url);
    const scripts = readdirSync(folder).filter((name) => name.endsWith(".js") && name !== "snd-1.js");
    expect(Object.keys(VENDOR_FILES).sort()).toEqual(scripts.sort());
    const font = readdirSync(new URL("Scc1t2/", folder)).map((name) => `Scc1t2/${name}`);
    expect(Object.keys(SOUND_FILES).sort()).toEqual(["snd-1.js", ...font].sort());
    for (const [name, url] of [...Object.entries(VENDOR_FILES), ...Object.entries(SOUND_FILES)]) {
      expect(url().href.endsWith(`/vendor/abc2svg/${name}`)).toBe(true);
      expect(existsSync(url()), name).toBe(true);
    }
  });
});
