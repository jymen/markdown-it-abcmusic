import { describe, expect, it, vi } from "vitest";
import { abc2svgDraw } from "../src/engine/draw.js";
import { nodeAbc2svg } from "../src/engine/node.js";
import { withoutScriptDirectives } from "../src/engine/scriptDirectives.js";

/**
 * abc2svg never runs or draws the code a text carries. Ported from AbcMusicStudio's `scriptDirectives.test.ts`; the
 * package has no score model, so the second test checks the drawing alone and the third the module loader directly.
 */

const engine = nodeAbc2svg() as unknown as Record<string, unknown>;

const TUNE = [
  "X:1",
  "T:t",
  '%%show_source *<img src=x onerror="abc2svg.pwned = 1">',
  '%%titlefont x</style><img src=x onerror="abc2svg.pwned = 1"> 20',
  '%%composerfont serif 12 class=a"onmouseover="abc2svg.pwned=1',
  "%%historyfont serif 10 class=plain-name_1",
  "%%gchordfont Satisfy 14",
  "M:4/4",
  "L:1/8",
  "K:G",
  "%%beginjs",
  "abc2svg.pwned = (abc2svg.pwned || 0) + 1;",
  "%%endjs",
  "I:beginjs",
  "abc2svg.pwned = (abc2svg.pwned || 0) + 1;",
  "I:endjs",
  "%%loadjs ../../../package.json",
  "%%beginsvg",
  '<script>abc2svg.pwned = 1</script><g onload="abc2svg.pwned = 1"></g>',
  "%%endsvg",
  "%%beginml",
  '<img src=x onerror="abc2svg.pwned = 1">',
  "%%endml",
  "%%begintext",
  "some words",
  "%%endtext",
  "GABc d2B2|",
  "",
].join("\n");

describe("script directives", () => {
  it("become comment lines of the same length, the text blocks and the music untouched", () => {
    const safe = withoutScriptDirectives(TUNE);
    expect(safe.length).toBe(TUNE.length);
    expect(safe.split("\n").map((l) => l.length)).toEqual(TUNE.split("\n").map((l) => l.length));
    expect(safe).not.toMatch(/beginjs|pwned|loadjs|<script|onerror|onload|beginsvg|beginml/);
    expect(safe).toContain("%%begintext\nsome words\n%%endtext\nGABc d2B2|");
    // A font line is kept unless its value could leave the drawing's <style>.
    expect(safe).toContain("%%gchordfont Satisfy 14");
    expect(withoutScriptDirectives("%abc %%beginjs\nx()\n%abc %%endjs\n")).toBe("%             \n%  \n%           \n");
    // The directive prefix never changes, so `!beginjs` stays what abc2svg reads as music text, never a directive.
    expect(withoutScriptDirectives("%%ss-pref !\n!beginjs\nx()\n!endjs\n")).toBe(
      "%          \n!beginjs\nx()\n!endjs\n",
    );
    const crlf = "X:1\r\n%%loadjs evil.js\r\nK:C\r\nC|\r\n";
    expect(withoutScriptDirectives(crlf)).toBe(`X:1\r\n%${" ".repeat("%%loadjs evil.js".length - 1)}\r\nK:C\r\nC|\r\n`);
  });

  it("are not run by the drawing, and the drawing holds no script or handler", () => {
    nodeAbc2svg().modules.load(
      withoutScriptDirectives(TUNE),
      () => undefined,
      () => undefined,
    );
    const drawing = abc2svgDraw(nodeAbc2svg(), TUNE);
    expect(engine.pwned).toBeUndefined();
    expect(drawing.markup).toContain("<svg");
    expect(drawing.markup).not.toMatch(/<script|onload|onerror|onmouseover|<img/i);
  });

  it("load no file: the module loader is never asked, and refuses a path anyway", () => {
    const node = nodeAbc2svg();
    const load = node.loadjs;
    if (!load) {
      throw new Error("abc2svg has no loadjs");
    }
    const asked: string[] = [];
    node.loadjs = (file, relay, onerror) => {
      asked.push(file);
      load(file, relay, onerror);
    };
    try {
      expect(
        node.modules.load(
          withoutScriptDirectives(TUNE),
          () => undefined,
          () => undefined,
        ),
      ).toBe(true);
    } finally {
      node.loadjs = load;
    }
    expect(asked).toEqual([]);
    const relay = vi.fn();
    const refused = vi.fn();
    load("../../../package.json", relay, refused);
    load("/etc/passwd", relay, refused);
    expect(relay).not.toHaveBeenCalled();
    expect(refused).toHaveBeenCalledTimes(2);
  });

  it("cannot reach code generation in the server's abc2svg either", () => {
    const run = engine.Abc as new (user: object) => { tosvg: (name: string, text: string) => void };
    const errors: string[] = [];
    const abc = new run({
      errmsg: (m: string) => errors.push(m),
      img_out: () => undefined,
      read_file: () => undefined,
    });
    expect(() => abc.tosvg("t", "X:1\nK:C\n%%beginjs\nabc2svg.pwned = 1;\n%%endjs\nC|\n")).toThrow(
      /Code generation from strings disallowed/,
    );
    expect(engine.pwned).toBeUndefined();
  });
});

describe("font directives", () => {
  it("keep a plain class name and neutralise one that leaves its attribute", () => {
    const plain = "%%titlefont serif 20 class=title-a_1";
    const quoted = '%%titlefont serif 20 class=a"onmouseover="x';
    const apostrophe = "%%titlefont serif 20 class=a'b";
    expect(withoutScriptDirectives(`X:1\n${plain}\nK:C\n`)).toContain(plain);
    expect(withoutScriptDirectives(`X:1\n${quoted}\nK:C\n`)).not.toContain("onmouseover");
    expect(withoutScriptDirectives(`X:1\n${apostrophe}\nK:C\n`)).not.toContain("class=a'b");
  });
});

describe("PostScript, tune selection and prototype names (automated review, 2026-12-27)", () => {
  it("neutralise a %%beginps block, whose interpreter reaches the page", () => {
    const text = "X:1\nK:C\n%%beginps\n.window (eval) 1 .call\n%%endps\nC|\n";
    const safe = withoutScriptDirectives(text);
    expect(safe).not.toContain(".window");
    expect(safe).not.toContain("beginps");
    expect(safe).toContain("C|");
    expect(safe.length).toBe(text.length);
  });

  it("neutralise %%select and any line naming __proto__, constructor or prototype", () => {
    const text = "%%select (a+)+$\nX:1\n%%map __proto__ C print=D\nK:C\n[I:map constructor C] C|\n";
    const safe = withoutScriptDirectives(text);
    expect(safe).not.toMatch(/select|__proto__|constructor/);
    expect(safe.split("\n").map((l) => l.length)).toEqual(text.split("\n").map((l) => l.length));
  });

  it("leave an ordinary %%map alone", () => {
    const text = "X:1\n%%map mymap C print=D\nK:C\nC|\n";
    expect(withoutScriptDirectives(text)).toBe(text);
  });
});

describe("escapes, selector expressions and an added X: line (automated review, 2026-12-27)", () => {
  it("read a line with its \\u escapes decoded, as abc2svg acts on it", () => {
    for (const line of [
      "%%\\u006coadjs evil.js",
      "%%map \\u005f_proto__ C print=D",
      "%%titlefont x\\u003c/style\\u003e 20",
      "%%\\u0062eginjs",
    ]) {
      const text = `X:1\n${line}\nK:C\nC|\n`;
      expect(withoutScriptDirectives(text)).toBe(`X:1\n%${" ".repeat(line.length - 1)}\nK:C\nC|\n`);
    }
    expect(withoutScriptDirectives("X:1\nT:Caf\\u00e9\nK:C\nC|\n")).toBe("X:1\nT:Caf\\u00e9\nK:C\nC|\n");
  });

  it("neutralise %%tune and %%voice whose argument is not plain words, keeping plain ones", () => {
    expect(withoutScriptDirectives("%%tune (a+)+$\nX:1\nK:C\nC|\n")).toBe("%            \nX:1\nK:C\nC|\n");
    expect(withoutScriptDirectives("%%voice (a|a)*b\nX:1\nK:C\nC|\n")).toBe("%              \nX:1\nK:C\nC|\n");
    const plain = "%%voice T1 % the tenor\n%%tune Reel\nX:1\nK:C\nC|\n";
    expect(withoutScriptDirectives(plain)).toBe(plain);
  });

  it("guard a text with no X: line once the line is added, so leading spaces cannot hide a block", () => {
    abc2svgDraw(nodeAbc2svg(), " %%beginjs\nabc2svg.pwned = 1;\n%%endjs\nK:C\nC|\n");
    expect(engine.pwned).toBeUndefined();
  });

  it("let no escaped %%map write onto Object.prototype", () => {
    abc2svgDraw(nodeAbc2svg(), "X:1\n%%map \\u005f_proto__ C print=D\nK:C\nC|\n");
    expect(Object.keys(Object.prototype)).toEqual([]);
  });
});

describe("abc2svg's own escape decoding, raw selectors and the text at the call (automated review, 2026-12-27)", () => {
  it("decode as cnv_escape does: an unknown escape loses its backslash, \\u reads four characters as Number does", () => {
    for (const line of [
      "%%map __proto\\__ C print=D",
      "%%map \\u5f  _proto__ C print=D",
      "%%\\loadjs x.js",
      "%%tune \\%(a+)+!",
      "%%\\u0074une (a+)+$",
    ]) {
      const text = `X:1\n${line}\nK:C\nC|\n`;
      expect(withoutScriptDirectives(text)).toBe(`X:1\n%${" ".repeat(line.length - 1)}\nK:C\nC|\n`);
    }
    expect(withoutScriptDirectives("%%voice %|(a+)+!\nX:1\nK:C\nC|\n")).toBe("%%voice %|(a+)+!\nX:1\nK:C\nC|\n");
    expect(withoutScriptDirectives("X:1\n%%text Caf\\'e\nK:C\nC|\n")).toBe("X:1\n%%text Caf\\'e\nK:C\nC|\n");
  });

  it("let no prototype name assembled by a later transform reach abc2svg", () => {
    for (const text of [
      "X:1\n%%map __proto\\__ C print=D\nK:C\nC|\n",
      "X:1\n%%map \\u5f  _proto__ C print=D\nK:C\nC|\n",
      "X:1\nK:C\n[ I:map\v__pro to__\vC\vprint=D] C|\n",
    ]) {
      abc2svgDraw(nodeAbc2svg(), text);
    }
    expect(Object.keys(Object.prototype)).toEqual([]);
  });
});
