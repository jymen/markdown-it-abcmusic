// The demo page (`npm run demo`): a static server over this repository on 127.0.0.1, port 5199 by default
// (DEMO_PORT to change it). It serves demo/, dist/, vendor/, fonts.css and the two browser builds the page's import
// map names from node_modules, nothing else. No bundler: the page uses the package as `dist/browser.js`.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PORT = Number(process.env.DEMO_PORT ?? 5199);
const SERVED = [
  "demo/",
  "dist/",
  "vendor/abc2svg/",
  "fonts.css",
  "node_modules/markdown-it/dist/browser/",
  "node_modules/dompurify/dist/",
];
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".map": "application/json",
  ".png": "image/png",
};

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname);
  const relative = path === "/" ? "demo/index.html" : normalize(path.slice(1));
  if (relative.startsWith(`..${sep}`) || !SERVED.some((prefix) => relative.startsWith(prefix))) {
    response.writeHead(404).end("not served");
    return;
  }
  try {
    const body = await readFile(join(ROOT, relative));
    response.writeHead(200, { "content-type": TYPES[extname(relative)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end("not found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  process.stdout.write(`markdown-it-abcmusic demo: http://127.0.0.1:${PORT}/\n`);
});
