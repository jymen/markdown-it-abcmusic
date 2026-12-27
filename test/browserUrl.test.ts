// @vitest-environment jsdom
// @vitest-environment-options { "runScripts": "dangerously", "resources": "usable" }
import MarkdownIt from "markdown-it";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import markdownItAbcMusic, { drawPending, isAbc2svgLoaded } from "../src/browser.js";
import { startVendorServer, type VendorServer } from "./browser/server.js";

/** The browser entry with the page's own `abc2svgUrl`, and what a block shows when abc2svg cannot be fetched. */
declare const jsdom: { window: Window; reconfigure(settings: { url: string }): void };

let server: VendorServer;
beforeAll(async () => {
  server = await startVendorServer();
  jsdom.reconfigure({ url: `${server.origin}/page/` });
  Object.defineProperty(document, "defaultView", { value: jsdom.window });
});
afterAll(() => server.close());

const SCALE = ":::abc\nX:1\nT:Scale\nK:C\nCDEF GABc|\n:::\n";

describe("abc2svgUrl", () => {
  it("shows the ABC and a message in the block's language when abc2svg cannot be fetched", async () => {
    const md = new MarkdownIt().use(markdownItAbcMusic, { abc2svgUrl: `${server.origin}/missing/`, lang: "fr" });
    document.body.innerHTML = md.render(SCALE);
    expect(await drawPending()).toBe(1);
    expect(document.querySelector(".abc-music--error .abc-music__source")?.textContent).toBe(
      "X:1\nT:Scale\nK:C\nCDEF GABc|",
    );
    expect(document.querySelector(".abc-music__heading")?.textContent).toBe("Cette musique n'a pas pu être dessinée");
    expect(document.querySelector(".abc-music__message")?.textContent).toBe("abc2svg n'a pas pu être chargé");
    expect(isAbc2svgLoaded()).toBe(false);
  });

  it("fetches abc2svg from the page's own address, and tries again after a failure", async () => {
    const md = new MarkdownIt().use(markdownItAbcMusic, { abc2svgUrl: `${server.origin}/cdn/abc2svg` });
    document.body.innerHTML = md.render(`${SCALE}\n:::abc\nX:1\n%%ambitus 1\nK:G\nGABc|\n:::\n`);
    expect(await drawPending()).toBe(2);
    expect(document.querySelectorAll(".abc-music > svg").length).toBeGreaterThan(1);
    expect(server.requests.filter((path) => path.startsWith("/cdn/"))).toEqual([
      "/cdn/abc2svg/abc2svg-1.js",
      "/cdn/abc2svg/tunhd-1.js",
      "/cdn/abc2svg/ambitus-1.js",
    ]);
    expect(server.requests.some((path) => path.startsWith("/vendor/"))).toBe(false);
  });

  it("draws with each instance's own options once abc2svg is loaded", async () => {
    const french = new MarkdownIt().use(markdownItAbcMusic, { lang: "fr", transpose: 2 });
    const html = french.render(':::abc\nX:1\nK:G\n"G"GABc|\n:::\n');
    expect(html).toMatch(/^<div class="abc-music"><svg/);
    expect(html).toContain("Ouvrir dans AbcMusicStudio");
    expect(html).toContain(">A<");
  });
});
