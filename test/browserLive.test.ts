// @vitest-environment jsdom
// @vitest-environment-options { "runScripts": "dangerously", "resources": "usable" }

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import MarkdownIt from "markdown-it";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import markdownItAbcMusic, { activate, drawPending, loadAbc2svg } from "../src/browser.js";
import { openInAppUrl } from "../src/openInApp.js";
import { DEFAULT_PROGRAM_LINE } from "../src/tradInstruments.js";
import { startVendorServer, type VendorServer } from "./browser/server.js";

/**
 * Live mode and Play in jsdom, scripts on. jsdom has no Web Audio: the page gets a stand-in `AudioContext`, and the
 * server serves a stand-in `snd-1.js` that records what the package asks of abc2svg's player (`ToAudio`, `Audio5`)
 * and lets the test play its note callbacks. Real playback is checked in Chrome (README, "Play").
 */
declare const jsdom: { window: Window & typeof globalThis; reconfigure(settings: { url: string }): void };

const SND_STUB = `
var abcsf2 = [];
window.snd = { adds: 0, plays: [], stops: 0, conf: null };
function ToAudio() { return { add: function () { window.snd.adds++; } }; }
function Audio5(conf) {
  window.snd.conf = conf;
  return {
    play: function (start) { window.snd.plays.push(start); },
    stop: function () { window.snd.stops++; if (conf.onend) conf.onend(0); },
  };
}
`;

interface SndRecord {
  adds: number;
  plays: unknown[];
  stops: number;
  conf: { onnote: (offset: number, on: boolean) => void; onend: () => void; sfu: string } | null;
}
interface TestPage {
  snd?: SndRecord;
  ran?: boolean;
  AudioContext?: unknown;
  abc2svg: { loadjs: (file: string, relay: () => void, onerror: (file: string) => void) => void };
}
const page = () => jsdom.window as unknown as TestPage;

/** A stand-in for Web Audio: what the package touches in the click that asks for sound. */
class FakeAudioContext {
  state = "suspended";
  destination = {};
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  createBuffer() {
    return {};
  }
  createBufferSource() {
    return { buffer: null, connect() {}, start() {} };
  }
}

let server: VendorServer;
beforeAll(async () => {
  server = await startVendorServer({ "snd-1.js": SND_STUB });
  jsdom.reconfigure({ url: `${server.origin}/page/` });
  Object.defineProperty(document, "defaultView", { value: jsdom.window });
});
afterAll(() => server.close());
beforeEach(() => {
  page().AudioContext = FakeAudioContext;
});

const TUNE = 'X:1\nT:Live Scale\nM:4/4\nL:1/8\nK:G\n"G"GABc "D"defg|';
const FAILING = "X:1\nM:4/4\nL:1/8\nV:1 clef=zz\n";
const block = (abc: string) => `:::abc\n${abc}\n:::\n`;

async function until(condition: () => boolean, what: string, timeout = 3000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeout) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const button = (root: ParentNode, action: string) =>
  root.querySelector<HTMLButtonElement>(`[data-abc-music-action="${action}"]`) as HTMLButtonElement;
const view = (root: Element) => root.querySelector(":scope > .abc-music") as HTMLElement;
const title = (root: Element) => view(root).querySelector("text")?.textContent;

/** Types `text` into the block's editor as a reader would, and waits for the redrawn block. */
async function type(root: Element, text: string): Promise<void> {
  const area = root.querySelector("textarea") as HTMLTextAreaElement;
  const before = view(root);
  area.value = text;
  area.dispatchEvent(new jsdom.window.Event("input", { bubbles: true }));
  await until(() => view(root) !== before, "the redraw");
}

/** Renders `text` with `options` into the body and activates it. */
async function show(text: string, options: Parameters<typeof markdownItAbcMusic>[1]): Promise<HTMLElement[]> {
  document.body.innerHTML = new MarkdownIt().use(markdownItAbcMusic, options).render(text);
  await drawPending(document.body);
  return [...document.querySelectorAll<HTMLElement>(".abc-music-block")];
}

describe("live mode in the browser", () => {
  it("draws and activates through drawPending, loading neither the player nor anything for it", async () => {
    const [root] = await show(block(TUNE), { live: true, play: true });
    expect(root?.dataset.abcMusicActive).toBe("");
    expect(root?.querySelector<HTMLElement>(".abc-music__controls")?.hidden).toBe(false);
    expect(server.requests.some((path) => path.includes("snd-1") || path.includes("Scc1t2"))).toBe(false);
    expect(await activate(document.body)).toBe(0);
  });

  it("writes the static markup Node writes, which activate() brings to life", async () => {
    await loadAbc2svg();
    const md = new MarkdownIt().use(markdownItAbcMusic, { live: true, play: true });
    // Written by test/interactiveMarkup.test.ts with abcBlockHtml (Node).
    const node = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "fixtures/interactive/live-play.html"),
      "utf8",
    );
    expect(md.render(block(TUNE))).toBe(node);
    document.body.innerHTML = node;
    expect(await activate()).toBe(1);
    expect(document.querySelector<HTMLElement>(".abc-music__controls")?.hidden).toBe(false);
  });

  it("opens the ABC in a labelled text box, redraws as it changes, the link following, and Reset brings it back", async () => {
    const [root] = (await show(block(TUNE), { live: true })) as [HTMLElement];
    const original = view(root).outerHTML;
    const edit = button(root, "edit");
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    edit.click();
    expect(edit.getAttribute("aria-expanded")).toBe("true");
    const area = root.querySelector("textarea") as HTMLTextAreaElement;
    expect(edit.getAttribute("aria-controls")).toBe(area.closest(".abc-music__editor")?.id);
    expect(document.activeElement).toBe(area);
    expect(root.querySelector(`label[for="${area.id}"]`)?.textContent).toBe("ABC of this music");
    expect(area.value).toBe(TUNE);
    const reset = button(root, "reset");
    expect(reset.disabled).toBe(true);

    const edited = TUNE.replace("Live Scale", "Changed Scale");
    await type(root, edited);
    expect(title(root)).toBe("Changed Scale");
    expect(view(root).querySelector<HTMLAnchorElement>(".abc-music__open a")?.href).toBe(openInAppUrl(edited, "en"));
    expect(reset.disabled).toBe(false);

    const before = view(root);
    reset.click();
    await until(() => view(root) !== before, "the reset");
    expect(view(root).outerHTML).toBe(original);
    expect(area.value).toBe(TUNE);
    expect(reset.disabled).toBe(true);
    expect(document.activeElement).toBe(area);
  });

  it("shows the failed block while the text does not draw, Play disabled, and draws again once fixed", async () => {
    const [root] = (await show(block(TUNE), { live: true, play: true })) as [HTMLElement];
    button(root, "edit").click();
    await type(root, FAILING);
    expect(view(root).classList.contains("abc-music--error")).toBe(true);
    expect(view(root).querySelector(".abc-music__source")?.textContent).toBe(FAILING);
    expect(button(root, "play").disabled).toBe(true);
    expect(root.querySelector('[role="status"]')?.textContent).toBe("This music could not be drawn");
    await type(root, TUNE);
    expect(view(root).querySelector("svg")).not.toBeNull();
    expect(button(root, "play").disabled).toBe(false);
    expect(root.querySelector('[role="status"]')?.textContent).toBe("The music is drawn again");
  });

  it("runs none of the code an edit types, and fetches nothing it names", async () => {
    const [root] = (await show(block(TUNE), { live: true })) as [HTMLElement];
    button(root, "edit").click();
    const scripts = document.querySelectorAll("script").length;
    const requests = server.requests.length;
    await type(
      root,
      `X:1\nT:Probe\n%%beginjs\nwindow.ran = true;\n%%endjs\n%%loadjs evil-1.js\n%%beginsvg\n<script>window.ran = true;</script>\n%%endsvg\nK:C\n"<img src=x onerror=window.ran=true>"CDE|`,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(title(root)).toBe("Probe");
    expect(page().ran).toBeUndefined();
    expect(view(root).querySelector("script, img")).toBeNull();
    expect(document.querySelectorAll("script")).toHaveLength(scripts);
    expect(server.requests.slice(requests)).toEqual([]);
    expect(view(root).querySelector<HTMLAnchorElement>(".abc-music__open a")?.href).not.toContain("beginjs");
  });

  it("opens the editor on a click in the drawing, not on the link; Escape closes it and gives Edit the focus", async () => {
    const [root] = (await show(block(TUNE), { live: true })) as [HTMLElement];
    const link = view(root).querySelector(".abc-music__open a") as HTMLAnchorElement;
    link.addEventListener("click", (event) => event.preventDefault());
    link.click();
    expect(root.querySelector(".abc-music__editor")).toBeNull();
    view(root)
      .querySelector("svg")
      ?.dispatchEvent(new jsdom.window.MouseEvent("click", { bubbles: true }));
    const editor = root.querySelector<HTMLElement>(".abc-music__editor");
    expect(editor?.hidden).toBe(false);
    const area = root.querySelector("textarea") as HTMLTextAreaElement;
    area.dispatchEvent(new jsdom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(editor?.hidden).toBe(true);
    expect(button(root, "edit").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button(root, "edit"));
    // The Edit button toggles it too.
    button(root, "edit").click();
    expect(editor?.hidden).toBe(false);
    button(root, "edit").click();
    expect(editor?.hidden).toBe(true);
  });

  it("uses real buttons, with names in the block's language", async () => {
    const [root] = (await show(block(TUNE), { live: true, play: true, lang: "fr" })) as [HTMLElement];
    button(root, "edit").click();
    const buttons = [...root.querySelectorAll("button")];
    for (const each of buttons) {
      expect(each).toBeInstanceOf(jsdom.window.HTMLButtonElement);
      expect(each.type).toBe("button");
      expect(each.tabIndex).toBe(0);
    }
    expect(buttons.map((each) => each.textContent)).toEqual(["Écouter", "Modifier", "Rétablir"]);
    expect(root.querySelector("label")?.textContent).toBe("ABC de cette musique");
    expect(root.querySelector(".abc-music__controls")?.getAttribute("aria-label")).toBe("Musique");
    expect(root.querySelector(".abc-music__hint")?.textContent).toContain("Rétablir");
  });
});

describe("Play in the browser", () => {
  it("loads the player on the first Play only, plays, lights the notes, and stops", async () => {
    const [root] = (await show(block(TUNE), { play: true })) as [HTMLElement];
    expect(server.requests.filter((path) => path.endsWith("snd-1.js"))).toHaveLength(0);
    const play = button(root, "play");
    play.click();
    expect(play.textContent).toBe("Loading the sound…");
    expect(play.getAttribute("aria-busy")).toBe("true");
    await until(() => play.textContent === "Stop", "playing");
    expect(play.hasAttribute("aria-busy")).toBe(false);
    expect(server.requests.filter((path) => path.endsWith("snd-1.js"))).toEqual(["/vendor/abc2svg/snd-1.js"]);
    const snd = page().snd as SndRecord;
    expect(snd.adds).toBe(1);
    expect(snd.plays).toHaveLength(1);
    expect(snd.conf?.sfu).toBe("Scc1t2");

    const box = root.querySelector("rect.abc-music__note") as SVGRectElement;
    // The player counts in its own text, which starts with the default program line.
    const offset = Number(box.dataset.abcMusicNote) + DEFAULT_PROGRAM_LINE.length;
    snd.conf?.onnote(offset, true);
    expect(box.classList.contains("abc-music__note--on")).toBe(true);
    snd.conf?.onnote(offset, false);
    expect(box.classList.contains("abc-music__note--on")).toBe(false);

    snd.conf?.onnote(offset, true);
    play.click();
    await until(() => play.textContent === "Play", "stopped");
    expect(snd.stops).toBe(1);
    expect(root.querySelector(".abc-music__note--on")).toBeNull();
  });

  it("goes back to Play when the music ends, and loads the player once per page", async () => {
    const [root] = (await show(block(TUNE), { play: true })) as [HTMLElement];
    const play = button(root, "play");
    play.click();
    await until(() => play.textContent === "Stop", "playing");
    page().snd?.conf?.onend();
    expect(play.textContent).toBe("Play");
    expect(server.requests.filter((path) => path.endsWith("snd-1.js"))).toHaveLength(1);
  });

  it("stops one block when another starts", async () => {
    const [first, second] = (await show(`${block(TUNE)}\n${block(TUNE.replace("Live", "Other"))}`, {
      play: true,
    })) as [HTMLElement, HTMLElement];
    button(first, "play").click();
    await until(() => button(first, "play").textContent === "Stop", "the first playing");
    button(second, "play").click();
    await until(() => button(second, "play").textContent === "Stop", "the second playing");
    expect(button(first, "play").textContent).toBe("Play");
  });

  it("stops the music when the reader edits the block", async () => {
    const [root] = (await show(block(TUNE), { play: true, live: true })) as [HTMLElement];
    button(root, "play").click();
    await until(() => button(root, "play").textContent === "Stop", "playing");
    button(root, "edit").click();
    await type(root, TUNE.replace("Live", "Edited"));
    expect(button(root, "play").textContent).toBe("Play");
  });

  it("says so in the block's language when the browser has no Web Audio", async () => {
    page().AudioContext = undefined;
    const [root] = (await show(block(TUNE), { play: true, lang: "fr" })) as [HTMLElement];
    button(root, "play").click();
    expect(button(root, "play").textContent).toBe("Écouter");
    expect(root.querySelector('[role="status"]')?.textContent).toBe("Le son n'est pas disponible dans ce navigateur");
  });

  it("lets abc2svg fetch its sound font files by name, and nothing else", async () => {
    const results: string[] = [];
    const ask = (file: string) =>
      new Promise<void>((resolve) =>
        page().abc2svg.loadjs(
          file,
          () => {
            results.push(`ok ${file}`);
            resolve();
          },
          () => {
            results.push(`refused ${file}`);
            resolve();
          },
        ),
      );
    const before = server.requests.length;
    await ask("Scc1t2/73.js");
    await ask("Scc1t2/0.js");
    await ask("Scc1t2/../evil.js");
    await ask("https://example.com/Scc1t2/0.js");
    await ask("Scc1t2/999.js");
    expect(results).toEqual([
      "ok Scc1t2/73.js",
      "refused Scc1t2/0.js",
      "refused Scc1t2/../evil.js",
      "refused https://example.com/Scc1t2/0.js",
      "refused Scc1t2/999.js",
    ]);
    expect(server.requests.slice(before)).toEqual(["/vendor/abc2svg/Scc1t2/73.js"]);
  });
});
