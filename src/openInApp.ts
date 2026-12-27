import type { AbcMusicLang } from "./options.js";

/**
 * The "Open in AbcMusicStudio" link. AbcMusicStudio's `/learn` page opens the tune a URL fragment carries
 * (`/learn#t=…`, the app's `src/lib/learn/fragment.ts`): the JSON `{"abc": …}`, deflated (deflate-raw) and in
 * base64url. The fragment never reaches a server. Rendering is synchronous and the browser's compression API is
 * not, so the deflate stream is written with stored (uncompressed) blocks, which every inflater reads: the link is
 * about a third longer than the ABC, and the same in Node and in the browser.
 *
 * `/learn` takes one tune with a `K:` line, at most 64 KB, without script directives. A block it would refuse
 * (several `X:` tunes, no `K:`, too long) links to `/abc-check` instead, the app's "Check my ABC" page, which opens
 * empty: the reader pastes the tune there.
 */
export const APP_ORIGIN = "https://www.abcmusicstudio.org";

/** `/learn`'s limit on the ABC, in UTF-8 bytes (the app's `LEARN_TEXT_LIMIT`). */
export const LEARN_TEXT_LIMIT = 64 * 1024;

const X_LINES = /^X:/gm;
const K_LINE = /^K:/m;
const PLUS = /\+/g;
const SLASH = /\//g;
const PADDING = /=+$/;
/** A stored block holds at most this many bytes. */
const STORED_BLOCK = 0xffff;

/** `data` as a deflate-raw stream of stored blocks (RFC 1951, section 3.2.4). */
export function storedDeflateRaw(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const blocks = Math.max(1, Math.ceil(data.length / STORED_BLOCK));
  const out = new Uint8Array(data.length + blocks * 5);
  let at = 0;
  for (let block = 0; block < blocks; block += 1) {
    const chunk = data.subarray(block * STORED_BLOCK, (block + 1) * STORED_BLOCK);
    out[at] = block === blocks - 1 ? 1 : 0;
    out[at + 1] = chunk.length & 0xff;
    out[at + 2] = chunk.length >>> 8;
    out[at + 3] = ~chunk.length & 0xff;
    out[at + 4] = (~chunk.length >>> 8) & 0xff;
    out.set(chunk, at + 5);
    at += 5 + chunk.length;
  }
  return out;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(PLUS, "-").replace(SLASH, "_").replace(PADDING, "");
}

/** True when `/learn` opens `abc`: one tune, a `K:` line, within its size limit. */
export function learnAccepts(abc: string): boolean {
  return (
    (abc.match(X_LINES)?.length ?? 0) <= 1 &&
    K_LINE.test(abc) &&
    new TextEncoder().encode(abc).length <= LEARN_TEXT_LIMIT
  );
}

/** The address that opens `abc` in AbcMusicStudio, in `lang`'s pages. `abc` must already be free of script directives. */
export function openInAppUrl(abc: string, lang: AbcMusicLang): string {
  const prefix = lang === "fr" ? `${APP_ORIGIN}/fr` : APP_ORIGIN;
  if (!learnAccepts(abc)) {
    return `${prefix}/abc-check`;
  }
  const json = new TextEncoder().encode(JSON.stringify({ abc }));
  return `${prefix}/learn#t=${base64Url(storedDeflateRaw(json))}`;
}
