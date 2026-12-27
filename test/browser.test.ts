// @vitest-environment jsdom
// @vitest-environment-options { "runScripts": "dangerously", "resources": "usable" }
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import MarkdownIt from "markdown-it";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import markdownItAbcMusic, { drawPending, isAbc2svgLoaded, loadAbc2svg } from "../src/browser.js";
import { startVendorServer, type VendorServer } from "./browser/server.js";

/**
 * The browser entry in jsdom, which runs the `<script>` elements it adds: abc2svg fetched from its default
 * addresses (`vendorFiles.ts`), lazily, once.
 */
declare const jsdom: { window: Window; reconfigure(settings: { url: string }): void };

let server: VendorServer;
beforeAll(async () => {
  server = await startVendorServer();
  jsdom.reconfigure({ url: `${server.origin}/page/` });
  // Vitest copies the window's globals onto Node's and makes `defaultView` that copy; scripts run in jsdom's own
  // window, which a browser's `document.defaultView` is.
  Object.defineProperty(document, "defaultView", { value: jsdom.window });
});
afterAll(() => server.close());

const SCALE = ":::abc\nX:1\nT:Scale\nM:4/4\nL:1/8\nK:C\nCDEF GABc|\n:::\n";

describe("markdown-it-abcmusic in the browser", () => {
  it("renders placeholders before abc2svg is here, without fetching anything for them alone", () => {
    const html = new MarkdownIt().use(markdownItAbcMusic).render(`text\n\n${SCALE}`);
    expect(html).toContain('<div class="abc-music abc-music--pending" data-abc-music="');
    expect(html).toContain("<pre>X:1\nT:Scale");
    expect(html).not.toContain("<svg");
  });

  it("draws the placeholders with drawPending, from the default vendor addresses", async () => {
    const md = new MarkdownIt().use(markdownItAbcMusic);
    document.body.innerHTML = md.render(`${SCALE}\n${SCALE.replace("Scale", "Second")}`);
    expect(await drawPending(document.body)).toBe(2);
    expect(document.querySelectorAll(".abc-music--pending")).toHaveLength(0);
    expect(document.querySelectorAll(".abc-music > svg").length).toBeGreaterThan(1);
    expect(document.querySelectorAll(".abc-music__open a")).toHaveLength(2);
    expect(isAbc2svgLoaded()).toBe(true);
    expect(server.requests).toEqual(["/vendor/abc2svg/abc2svg-1.js", "/vendor/abc2svg/tunhd-1.js"]);
  });

  it("draws during md.render once abc2svg is loaded", async () => {
    await loadAbc2svg();
    const html = new MarkdownIt().use(markdownItAbcMusic).render(SCALE);
    expect(html).toMatch(/^<div class="abc-music"><svg/);
  });

  it("fetches a module only when a block asks for it", async () => {
    const md = new MarkdownIt().use(markdownItAbcMusic);
    const html = md.render(":::abc\nX:1\n%%ambitus 1\nK:C\nCDEF GABc|\n:::\n");
    expect(html).toContain("abc-music--pending");
    document.body.innerHTML = html;
    expect(await drawPending()).toBe(1);
    expect(server.requests.filter((path) => path.endsWith("ambitus-1.js"))).toHaveLength(1);
    expect(md.render(":::abc\nX:1\n%%ambitus 1\nK:D\nDEFG ABcd|\n:::\n")).toMatch(/^<div class="abc-music"><svg/);
  });

  it("returns 0 when there is nothing to draw", async () => {
    document.body.innerHTML = "<p>nothing</p>";
    expect(await drawPending()).toBe(0);
  });

  it("loads no script a score names, and runs none of its code", async () => {
    await loadAbc2svg();
    const before = server.requests.length;
    const md = new MarkdownIt().use(markdownItAbcMusic);
    document.body.innerHTML = md.render(
      ":::abc\nX:1\n%%loadjs evil-1.js\n%%beginjs\nwindow.ran = true;\n%%endjs\n%%beginsvg\n<script>window.ran = true;</script>\n%%endsvg\nK:C\nCDE|\n:::\n",
    );
    await drawPending();
    expect(server.requests.slice(before)).toEqual([]);
    expect((document.defaultView as unknown as { ran?: boolean }).ran).toBeUndefined();
    expect(document.querySelector(".abc-music script")).toBeNull();
    expect(document.querySelectorAll("head script")).toHaveLength(3);
  });

  it("shows a failed block coloured, its messages placed in the block's own lines, in the block's language", async () => {
    const md = new MarkdownIt().use(markdownItAbcMusic, { lang: "fr" });
    document.body.innerHTML = md.render("# Page\n\nText.\n\n:::abc\nX:1\nM:4/4\nL:1/8\nV:1 clef=zz\n:::\n");
    await drawPending(document.body);
    const failed = document.querySelector(".abc-music--error");
    expect(failed?.querySelector(".abc-music__heading")?.textContent).toBe("Cette musique n'a pas pu être dessinée");
    expect(failed?.querySelector(".abc-music__source")?.textContent).toBe("X:1\nM:4/4\nL:1/8\nV:1 clef=zz");
    expect(failed?.querySelectorAll(".abc-tok-field")).toHaveLength(4);
    expect(failed?.querySelector(".abc-music__line--flagged")?.textContent).toBe("V:1 clef=zz");
    expect([...(failed?.querySelectorAll(".abc-music__message") ?? [])].map((li) => li.textContent)).toContain(
      "Ligne 4, colonne 3 Unknown clef 'zz'",
    );
    // Drawn at once by md.render now abc2svg is here: the same HTML.
    expect(md.render(":::abc\nX:1\nM:4/4\nL:1/8\nV:1 clef=zz\n:::\n")).toBe(`${failed?.outerHTML}\n`);
  });

  it("draws every parity fixture to the same HTML as Node: the app's, or the package's failed block", async () => {
    await loadAbc2svg();
    const here = dirname(fileURLToPath(import.meta.url));
    const fixtures = join(here, "fixtures/parity");
    const ids = readdirSync(fixtures).filter((name) => name.endsWith(".abc"));
    expect(ids.length).toBeGreaterThanOrEqual(8);
    const md = new MarkdownIt({ html: true, linkify: true, typographer: true }).use(markdownItAbcMusic, {
      openInApp: false,
    });
    // Node's failed blocks, as test/parity.test.ts wrote them.
    const failed = new Set(readdirSync(join(here, "fixtures/failed")));
    expect(failed.size).toBeGreaterThanOrEqual(2);
    for (const name of ids) {
      const abc = readFileSync(join(fixtures, name), "utf8");
      const html = md.render(`:::abc\n${abc.endsWith("\n") ? abc : `${abc}\n`}:::\n`);
      const page = name.replace(/\.abc$/, ".html");
      const expected = failed.has(page) ? join(here, "fixtures/failed", page) : join(fixtures, page);
      expect(html, name).toBe(readFileSync(expected, "utf8"));
    }
  });
});
