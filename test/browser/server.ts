import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A local HTTP server for the browser tests: the vendored abc2svg files under `/vendor/abc2svg/` (where the default
 * addresses point once Vite has transformed `new URL(…, import.meta.url)`) and under `/cdn/abc2svg/` (an
 * `abc2svgUrl` of the page's own), the player and its sound font included. It records every path asked for.
 */
// Not `new URL(…, import.meta.url)`: in a jsdom test Vite rewrites that form into a page address.
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), "../../vendor/abc2svg");
const SERVED = /^\/(?:vendor|cdn)\/abc2svg\/([A-Za-z0-9]+-1\.js|Scc1t2\/\d+\.js)$/;

export interface VendorServer {
  readonly origin: string;
  readonly requests: string[];
  close(): Promise<void>;
}

/** `stubs`: files served with the given text in place of the vendored one (the player, under test). */
export async function startVendorServer(stubs: Readonly<Record<string, string>> = {}): Promise<VendorServer> {
  const requests: string[] = [];
  const server: Server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    requests.push(path);
    const file = SERVED.exec(path)?.[1];
    if (!file) {
      response.writeHead(404).end();
      return;
    }
    const stub = stubs[file];
    if (stub !== undefined) {
      response.writeHead(200, { "content-type": "text/javascript" }).end(stub);
      return;
    }
    readFile(join(VENDOR, file)).then(
      (body) => response.writeHead(200, { "content-type": "text/javascript" }).end(body),
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
