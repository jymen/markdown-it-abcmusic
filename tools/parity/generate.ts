// Runs the app's own :::abc code (read only) and writes the expected output for the package's parity test.
import { mkdirSync, writeFileSync } from "node:fs";
import { renderMarkdown } from "$lib/server/markdown";
import { drawAbcBlock } from "$lib/server/markdownAbc";
import { CASES } from "./cases.mjs";

const out = process.env.PARITY_OUT ?? "";
if (!out) throw new Error("PARITY_OUT not set");
mkdirSync(out, { recursive: true });
for (const [id, abc] of Object.entries(CASES as Record<string, string>)) {
  writeFileSync(`${out}/${id}.abc`, abc);
  const drawing = drawAbcBlock(abc);
  writeFileSync(`${out}/${id}.drawing.json`, `${JSON.stringify(drawing, null, 1)}\n`);
  writeFileSync(`${out}/${id}.html`, renderMarkdown(`:::abc\n${abc.endsWith("\n") ? abc : `${abc}\n`}:::\n`));
  console.log(id, drawing.kind);
}
