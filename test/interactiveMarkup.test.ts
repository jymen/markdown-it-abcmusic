import { readdirSync, readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { abcBlockHtml } from "../src/nodeRender.js";
import { type MarkdownItAbcMusicOptions, resolveOptions } from "../src/options.js";
import { renderMarkdown, renderUserMarkdown } from "./helpers.js";

/** The static markup of live mode and Play, written in Node for the browser entry to activate. */

const TUNE = 'X:1\nT:Live Scale\nM:4/4\nL:1/8\nK:G\n"G"GABc "D"defg|\n';
const FAILED = "X:1\nM:4/4\nL:1/8\nV:1 clef=zz\n";
const block = (abc: string) => `:::abc\n${abc}:::\n`;

/** The wrapper's element, parsed as a browser would. */
function parsed(html: string): HTMLElement {
  const element = new JSDOM(html).window.document.querySelector<HTMLElement>(".abc-music-block");
  if (!element) {
    throw new Error("no .abc-music-block");
  }
  return element;
}

describe("live mode and Play, options off", () => {
  it("leave every block as it was: parity fixtures byte for byte", () => {
    const fixtures = new URL("fixtures/parity/", import.meta.url);
    const failed = new Set(readdirSync(new URL("fixtures/failed/", import.meta.url)));
    for (const name of readdirSync(fixtures).filter((file) => file.endsWith(".abc"))) {
      const abc = readFileSync(new URL(name, fixtures), "utf8");
      const page = name.replace(/\.abc$/, ".html");
      const expected = readFileSync(
        failed.has(page) ? new URL(`fixtures/failed/${page}`, import.meta.url) : new URL(page, fixtures),
        "utf8",
      );
      const text = block(abc.endsWith("\n") ? abc : `${abc}\n`);
      expect(renderMarkdown(text, { openInApp: false, live: false, play: false }), name).toBe(expected);
    }
  });

  it("are off by default", () => {
    expect(resolveOptions()).toMatchObject({ live: false, play: false });
    expect(renderMarkdown(block(TUNE))).not.toContain("abc-music-block");
  });

  it("must be true or false", () => {
    expect(() => resolveOptions({ live: "yes" } as unknown as MarkdownItAbcMusicOptions)).toThrow(TypeError);
    expect(() => resolveOptions({ play: 1 } as unknown as MarkdownItAbcMusicOptions)).toThrow(TypeError);
  });
});

describe("live mode and Play, options on", () => {
  it("wrap the block with its ABC, its options and hidden buttons, and nothing that runs", () => {
    const html = renderMarkdown(block(TUNE), { live: true, play: true });
    expect(html).toMatch(/^<div class="abc-music-block" data-abc-music-abc="/);
    expect(html).not.toMatch(/<script|\son\w+=|javascript:/i);
    const root = parsed(html);
    expect(root.dataset.abcMusicAbc).toBe(TUNE.replace(/\n$/, ""));
    expect(JSON.parse(root.dataset.abcMusicOptions ?? "")).toEqual({ live: true, play: true });
    const controls = root.querySelector<HTMLElement>(":scope > .abc-music__controls");
    expect(controls?.hidden).toBe(true);
    expect(controls?.getAttribute("role")).toBe("group");
    expect(controls?.getAttribute("aria-label")).toBe("Music");
    const buttons = [...(controls?.querySelectorAll("button") ?? [])];
    expect(buttons.map((b) => [b.type, b.dataset.abcMusicAction, b.textContent, b.disabled])).toEqual([
      ["button", "play", "Play", false],
      ["button", "edit", "Edit", false],
    ]);
    expect(buttons[1]?.getAttribute("aria-expanded")).toBe("false");
    expect(root.querySelector(":scope > style")?.textContent).toContain(".abc-music__note--on");
    expect(root.querySelector(":scope > .abc-music > .abc-music__open a")).not.toBeNull();
  });

  it("give each note and rest an invisible box when Play is on, and change nothing else in the drawing", () => {
    const plain = renderMarkdown(block(TUNE));
    const played = parsed(renderMarkdown(block(TUNE), { play: true }));
    const boxes = [...played.querySelectorAll("rect.abc-music__note")];
    expect(boxes).toHaveLength(8);
    for (const box of boxes) {
      expect(box.getAttribute("fill-opacity")).toBe("0");
      expect(TUNE.length + 400).toBeGreaterThan(Number(box.getAttribute("data-abc-music-note")));
    }
    for (const box of boxes) {
      box.remove();
    }
    const view = played.querySelector(":scope > .abc-music");
    // The drawing has a line break after each box; the rest is the block drawn without Play, byte for byte.
    expect(view?.outerHTML.replace(/\n(?=\n)/g, "")).toBe(plain.replace(/\n$/, ""));
  });

  it("leave the drawing exactly as it is with live mode alone", () => {
    const root = parsed(renderMarkdown(block(TUNE), { live: true }));
    expect(root.querySelector(":scope > .abc-music")?.outerHTML).toBe(renderMarkdown(block(TUNE)).replace(/\n$/, ""));
    expect([...root.querySelectorAll("button")].map((b) => b.dataset.abcMusicAction)).toEqual(["edit"]);
    expect(root.querySelector("rect.abc-music__note")).toBeNull();
  });

  it("offer Play disabled and Edit on a block that does not draw", () => {
    const root = parsed(renderMarkdown(block(FAILED), { live: true, play: true }));
    expect(root.querySelector(":scope > .abc-music.abc-music--error")).not.toBeNull();
    expect(root.querySelector<HTMLButtonElement>('[data-abc-music-action="play"]')?.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('[data-abc-music-action="edit"]')?.disabled).toBe(false);
  });

  it("speak French with lang fr", () => {
    const root = parsed(renderMarkdown(block(TUNE), { live: true, play: true, lang: "fr" }));
    expect(root.querySelector(".abc-music__controls")?.getAttribute("aria-label")).toBe("Musique");
    expect([...root.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Écouter", "Modifier"]);
  });

  it("carry the options the browser needs to draw the block the same way", () => {
    const options: MarkdownItAbcMusicOptions = {
      staffWidth: 500,
      scale: 1.2,
      transpose: -2,
      lang: "fr",
      openInApp: false,
      fonts: { chords: ["Segoe Print", "cursive"], title: "Rye" },
      live: true,
      abc2svgUrl: "https://cdn.example/abc2svg/",
    };
    const given = JSON.parse(parsed(renderMarkdown(block(TUNE), options)).dataset.abcMusicOptions ?? "");
    expect(given.abc2svgUrl).toBeUndefined();
    const { abc2svgUrl: _, ...drawing } = resolveOptions(options);
    expect(resolveOptions(given)).toEqual({ ...drawing, abc2svgUrl: null });
  });

  it("keep a score's code as text in the data attribute, and out of the drawing", () => {
    const evil = 'X:1\n%%beginjs\nwindow.ran = true;\n%%endjs\nK:C\n"<img src=x onerror=alert(1)>"CDE|\n';
    for (const html of [
      renderMarkdown(block(evil), { live: true, play: true }),
      renderUserMarkdown(block(evil), { live: true }),
    ]) {
      const root = parsed(html);
      expect(root.querySelector("script, img, foreignObject")).toBeNull();
      const handlers = [root, ...root.querySelectorAll("*")].flatMap((element) =>
        element.getAttributeNames().filter((name) => name.startsWith("on")),
      );
      expect(handlers).toEqual([]);
      expect(root.dataset.abcMusicAbc).toBe(evil.replace(/\n$/, ""));
    }
  });

  it("are what abcBlockHtml writes too (the fixture the browser test compares its own markup with)", async () => {
    const html = abcBlockHtml(TUNE.replace(/\n$/, ""), { live: true, play: true });
    expect(html).toBe(renderMarkdown(block(TUNE), { live: true, play: true }));
    await expect(html).toMatchFileSnapshot("fixtures/interactive/live-play.html");
  });
});
