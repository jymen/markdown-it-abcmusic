// @vitest-environment jsdom
// @vitest-environment-options { "runScripts": "dangerously", "resources": "usable" }
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activate } from "../src/browser.js";
import { startVendorServer, type VendorServer } from "./browser/server.js";

/**
 * A block's data attribute is page markup, which markdown with raw HTML lets anyone write: the address abc2svg's
 * scripts load from must never come from it, only from the host's own argument (automated review, 2026-12-27).
 * Its own file, so the page has loaded nothing from anywhere before the forged block is activated.
 */
declare const jsdom: { window: Window; reconfigure(settings: { url: string }): void };

/** jsdom has no Web Audio; without one, Play stops before loading anything, which would hide the forged address. */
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

/** abc2svg's player, stood in for: the test is about where files come from, not about sound. */
const SND_STUB = `
var abcsf2 = [];
function ToAudio() { return { add: function () {} }; }
function Audio5() { return { play: function () {}, stop: function () {} }; }
`;

let server: VendorServer;
beforeAll(async () => {
  server = await startVendorServer({ "snd-1.js": SND_STUB });
  jsdom.reconfigure({ url: `${server.origin}/page/` });
  Object.defineProperty(document, "defaultView", { value: jsdom.window });
  (jsdom.window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
});
afterAll(() => server.close());

describe("a forged abc2svgUrl in a block's data attribute", () => {
  it("is ignored: nothing is fetched from it, on activation or on Play", async () => {
    const node = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "fixtures/interactive/live-play.html"),
      "utf8",
    );
    document.body.innerHTML = node;
    const root = document.querySelector<HTMLElement>(".abc-music-block");
    const forged = { ...JSON.parse(root?.dataset.abcMusicOptions ?? "{}"), abc2svgUrl: `${server.origin}/evil/` };
    root?.setAttribute("data-abc-music-options", JSON.stringify(forged));
    expect(await activate()).toBe(1);
    root?.querySelector<HTMLButtonElement>('[data-abc-music-action="play"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(server.requests.some((path) => path.startsWith("/evil/"))).toBe(false);
  });
});
