import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ABC2SVG_VERSION, nodeAbc2svg } from "../src/engine/node.js";

/** abc2svg is shipped unmodified (LGPL-3.0-or-later): every vendored file still has the checksum it came with. */
const VENDOR = new URL("../vendor/abc2svg/", import.meta.url);

describe("vendored abc2svg", () => {
  const sums = readFileSync(new URL("SHA256SUMS", VENDOR), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(/\s+/) as [string, string]);

  it.each(sums)("has %s for %s, unchanged", (sum, file) => {
    expect(
      createHash("sha256")
        .update(readFileSync(new URL(file, VENDOR)))
        .digest("hex"),
    ).toBe(sum);
  });

  it("is the release the package names", () => {
    expect(nodeAbc2svg().version).toBe(`v${ABC2SVG_VERSION}`);
  });
});
