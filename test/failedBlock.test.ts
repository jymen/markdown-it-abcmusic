import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { abcBlockTuneLines, sourceLine } from "../src/abcBlock.js";
import { ABC_DIRECTIVES } from "../src/abcDirectives.js";
import { placeDecorations } from "../src/engine/warnings.js";
import { colouredAbcHtml, FAILED_BLOCK_CSS } from "../src/failedBlock.js";
import { drawAbcBlock } from "../src/index.js";
import { INTERACTIVE_CSS } from "../src/interactiveMarkup.js";
import { renderMarkdown, renderUserMarkdown } from "./helpers.js";

/** A block abc2svg cannot draw: no music, and a clef it does not know on the block's fourth line. */
const BAD_CLEF = "X:1\nM:4/4\nL:1/8\nV:1 clef=zz\n";
const block = (abc: string) => `:::abc\n${abc}:::\n`;
/** The block well below the top of its document. */
const DOCUMENT = `# A page\n\nSome words first.\n\n- one\n- two\n\n${block(BAD_CLEF)}\nAfter.\n`;

const parse = (html: string) => new JSDOM(html).window.document;

describe("a failed block's coloured ABC", () => {
  it("gives each token its kind's class, as the app's editor colours it", () => {
    const html = colouredAbcHtml('X:1\nK:G\n|:"G"G2A {c}B !trill!c>d (3efg z2:|\n%%MIDI program 1\nw: la la % words');
    expect(html).toContain('<span class="abc-tok-field">X:</span><span class="abc-tok-fieldValue">1</span>');
    expect(html).toContain('<span class="abc-tok-repeat">|:</span>');
    expect(html).toContain('<span class="abc-tok-chord">&quot;G&quot;</span>');
    expect(html).toContain('<span class="abc-tok-note">G</span><span class="abc-tok-length">2</span>');
    expect(html).toContain('<span class="abc-tok-grace">{c}</span>');
    expect(html).toContain('<span class="abc-tok-decoration">!trill!</span>');
    expect(html).toContain('<span class="abc-tok-length">&gt;</span>');
    expect(html).toContain('<span class="abc-tok-tuplet">(3</span>');
    expect(html).toContain('<span class="abc-tok-rest">z</span>');
    expect(html).toContain('<span class="abc-tok-directive">%%MIDI program 1</span>');
    expect(html).toContain('<span class="abc-tok-lyrics"> la la </span><span class="abc-tok-comment">% words</span>');
    // White space is left bare, as in the editor.
    expect(html).toContain('</span> <span class="abc-tok-grace">');
  });

  it("numbers lines one span each, and keeps the ABC as the pre's text", () => {
    const abc = "X:1\nT:x\n\nK:C\nCDEF|\n";
    const doc = parse(`<pre>${colouredAbcHtml(abc)}</pre>`);
    expect(doc.querySelectorAll(".abc-music__line")).toHaveLength(5);
    expect(doc.querySelector("pre")?.textContent).toBe(abc);
  });

  it("escapes every character of the ABC: a <script> and & stay text", () => {
    const abc =
      'X:1\nG:<script>alert("x")</script> & sons\nM:4/4\n%%beginjs\nwindow.ran = 1 && 2;\n%%endjs\n% "<img src=x onerror=alert(1)>"\nV:1 clef=zz\n';
    for (const html of [renderMarkdown(block(abc)), renderUserMarkdown(block(abc))]) {
      expect(html).toContain("abc-music--error");
      expect(html).not.toContain("<script");
      expect(html).not.toContain("<img");
      expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; sons");
      expect(html).toContain("&amp;&amp; 2;");
      const doc = parse(html);
      expect(doc.querySelectorAll("script, img")).toHaveLength(0);
      expect(doc.querySelector(".abc-music__source")?.textContent).toBe(abc.slice(0, -1));
    }
  });

  it("escapes abc2svg's messages too", () => {
    const html = renderMarkdown(block('X:1\nM:4/4\nV:1 clef="<b>&"\n'));
    expect(html).toContain("abc-music--error");
    expect(parse(html).querySelectorAll(".abc-music__messages b")).toHaveLength(0);
  });
});

describe("a failed block's messages", () => {
  it("count lines and columns in the block's own ABC, wherever the block sits", () => {
    expect(drawAbcBlock(BAD_CLEF)).toEqual({
      kind: "failed",
      messages: [
        // abc2svg reads the voice's clef when the header ends.
        { message: "End of file in tune header", line: 4, column: 3 },
        { message: "Unknown clef 'zz'", line: 4, column: 3 },
      ],
    });
    const doc = parse(renderMarkdown(DOCUMENT));
    const items = [...doc.querySelectorAll(".abc-music__message")].map((li) => li.textContent);
    expect(items).toEqual(["Line 4, column 3 End of file in tune header", "Line 4, column 3 Unknown clef 'zz'"]);
    const lines = [...doc.querySelectorAll(".abc-music__line")];
    expect(lines.map((line) => line.classList.contains("abc-music__line--flagged"))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(lines[3].querySelector(".abc-music__at")?.textContent).toBe("1");
  });

  it("are placed the same with the app's header already in the block, and transposed", () => {
    const withHeader = `${ABC_DIRECTIVES}\n${BAD_CLEF}`;
    const drawing = drawAbcBlock(withHeader, { transpose: -5 });
    expect(drawing.kind === "failed" && drawing.messages[1]).toEqual({
      message: "Unknown clef 'zz'",
      line: 14,
      column: 3,
    });
  });

  it("show the block's own words in English and in French", () => {
    const en = parse(renderMarkdown(DOCUMENT));
    expect(en.querySelector(".abc-music__heading")?.textContent).toBe("This music could not be drawn");
    expect(en.querySelector(".abc-music__messages-label")?.textContent).toBe("Messages from abc2svg");
    const fr = parse(renderMarkdown(DOCUMENT, { lang: "fr" }));
    expect(fr.querySelector(".abc-music__heading")?.textContent).toBe("Cette musique n'a pas pu être dessinée");
    expect(fr.querySelector(".abc-music__messages-label")?.textContent).toBe("Messages d'abc2svg");
    expect(fr.querySelector(".abc-music__message")?.textContent).toBe("Ligne 4, colonne 3 End of file in tune header");
    expect(fr.body.innerHTML.replaceAll("Cette musique n'a pas pu être dessinée", "")).not.toContain("could not");
  });

  it("a message with no place is shown without one", () => {
    const doc = parse(renderMarkdown(block("X:1\nK:C\n")));
    expect(doc.querySelector(".abc-music__message")?.innerHTML).toBe("nothing to draw");
    expect(doc.querySelectorAll(".abc-music__line--flagged")).toHaveLength(0);
  });

  it("places an unknown decoration, which abc2svg reports with no place, on its own !", () => {
    const text = "X:1\nK:C\n!foo! C D !bar! E !foo!F|";
    const unplaced = (name: string) => ({ message: `Unknown decoration '${name}'`, line: null, column: null });
    expect(placeDecorations([unplaced("foo"), unplaced("bar"), unplaced("foo"), unplaced("baz")], text)).toEqual([
      { message: "Unknown decoration 'foo'", line: 3, column: 1 },
      { message: "Unknown decoration 'bar'", line: 3, column: 11 },
      { message: "Unknown decoration 'foo'", line: 3, column: 19 },
      unplaced("baz"),
    ]);
  });
});

describe("the lines the package adds", () => {
  const TUNES = [
    "no tune",
    "K:G\nGABc|",
    "X:3\nT:Reel\nR:reel\nK:D\nDEFG|",
    `${ABC_DIRECTIVES}\nX:1\nK:C\nC|`,
    // The app's header with two directives missing: they are put back after its end.
    `${ABC_DIRECTIVES.split("\n")
      .filter((line) => !(line.startsWith("%%gchordfont") || line.startsWith("%%vocalfont")))
      .join("\n")}\nX:1\nK:C\nC|`,
  ];

  it.each(TUNES)("map every line of the text drawn back to the block's: %s", (abc) => {
    const { text, insertions } = abcBlockTuneLines(abc);
    const given = abc.split("\n");
    const drawn = text.split("\n");
    const kept = drawn.flatMap((line, index) => {
      const from = sourceLine(insertions, index);
      return from === null ? [] : [[line, given[from]]];
    });
    expect(kept).toHaveLength(given.length);
    for (const [line, original] of kept) {
      // Only a title font line is changed in place.
      if (!line.startsWith("%%titlefont")) {
        expect(line).toBe(original);
      }
    }
  });
});

describe("the published stylesheet", () => {
  it("is the failed block's own, then the live and Play block's", () => {
    expect(readFileSync(new URL("../abc-music.css", import.meta.url), "utf8")).toContain(
      `*/\n${FAILED_BLOCK_CSS}\n${INTERACTIVE_CSS}\n`,
    );
  });

  it("gives every token kind a themable colour, light and dark", () => {
    for (const kind of ["note", "bar", "chord", "decoration", "comment", "fieldValue"]) {
      expect(FAILED_BLOCK_CSS).toMatch(
        new RegExp(
          `:where\\(\\.abc-tok-${kind}\\)\\{color:var\\(--abc-tok-${kind},light-dark\\(#[0-9a-f]{6},#[0-9a-f]{6}\\)\\)`,
        ),
      );
    }
  });
});
