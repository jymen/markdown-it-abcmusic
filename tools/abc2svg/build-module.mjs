// Builds one abc2svg script from an abc2svg source tree exactly as its build.ninja `jscu` rule does: core/license, then
// the first line of each input (`head -qn1`), then the inputs concatenated and minified by abc2svg's own jsmin.js
// (written for QuickJS; run here in node:vm with the three QuickJS names it uses). Nothing is changed in any source.
//
//   node tools/abc2svg/build-module.mjs <abc2svg source tree> <input.js>… > out.js
//
// snd-1.js (abc2svg 1.23.7, which upstream no longer offers as a built file):
//   node tools/abc2svg/build-module.mjs <tree> util/play.js util/sndgen.js util/sndaud.js util/sf2-parser.js \
//     util/sndmid.js util/follow.js util/chord.js util/drum.js > vendor/abc2svg/snd-1.js
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const [root, ...inputs] = process.argv.slice(2);
if (!root || inputs.length === 0) {
  process.stderr.write("usage: build-module.mjs <abc2svg source tree> <input.js>…\n");
  process.exit(2);
}
const texts = inputs.map((input) => readFileSync(join(root, input), "utf8"));

function jsmin(input) {
  let out = "";
  const quickjs = {
    std: {
      in: { readAsString: () => input },
      err: {
        printf: (message) => {
          throw new Error(message);
        },
      },
      exit: (code) => {
        throw new Error(`jsmin exited with ${code}`);
      },
    },
    print: (...args) => {
      out += `${args.join(" ")}\n`;
    },
    scriptArgs: ["jsmin.js"],
  };
  vm.runInNewContext(readFileSync(join(root, "jsmin.js"), "utf8"), quickjs);
  return out;
}

let result = readFileSync(join(root, "core/license"), "utf8");
result += texts.map((text) => `${text.split("\n")[0]}\n`).join("");
result += jsmin(texts.join(""));
process.stdout.write(result);
