import type { MarkdownIt, StateBlock } from "markdown-it";
import {
  abcDirectivesFor,
  applyTitleFontForFamily,
  type BlockFonts,
  DEFAULT_FONTS,
  ensureAbcDirectivesLines,
  type LineInsertion,
} from "./abcDirectives.js";
import { tuneFamily } from "./tuneFamily.js";

/**
 * `:::abc` blocks in markdown (AbcMusicStudio's `src/lib/abcBlock.ts`, its docs/SCORE-ENGINE.md section 5.33). The
 * syntax is the one `markdown-it-abcmusic` 0.0.x read, so every text written for it keeps working: a line starting with `:::abc`, the ABC, then a line that trims
 * to `:::`. A block with no closing line is not a block. Two more forms: `:::abc` may follow text on
 * its line, after a space, and that text stays a paragraph before the block; and a whole block may sit on one line,
 * `:::abc <ABC> :::`, its ABC set back on lines by `oneLineAbc`. The rule only reads the block into an `abc_block`
 * token whose content is the ABC; `render.ts` draws it as HTML.
 */
export const ABC_BLOCK = "abc_block";

const lineAt = (state: StateBlock, line: number): string =>
  state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);

const OPENER = ":::abc";
/** `:::abc` after text, preceded by a space and followed by a space or the line's end, so `` `:::abc` `` in prose is not one. */
const OPENER_AFTER_TEXT = /\s:::abc(?=\s|$)/;
const ONE_LINE_OPEN = /^\s/;
const ONE_LINE_CLOSE = /\s:::$/;

/** Where the line's `:::abc` starts, or -1. */
function openerAt(line: string): number {
  if (line.startsWith(OPENER)) {
    return 0;
  }
  const match = OPENER_AFTER_TEXT.exec(line);
  return match ? match.index + 1 : -1;
}

/** The ABC of a one-line block (`:::abc <ABC> :::`, from the opener on), or null when the line is not one. */
function oneLineContent(fromOpener: string): string | null {
  const rest = fromOpener.slice(OPENER.length).trimEnd();
  if (!(ONE_LINE_OPEN.test(rest) && ONE_LINE_CLOSE.test(rest))) {
    return null;
  }
  const abc = rest.slice(0, -3).trim();
  return abc === "" ? null : abc;
}

const FIELD_START = /\s+(?=[A-Z]:)/;
const K_FIELD = /(?:^|\s)K:\s*/;
const KEY_MODE =
  /^(?:maj|major|min|minor|m|ion|ionian|dor|dorian|phr|phrygian|lyd|lydian|mix|mixolydian|aeo|aeolian|loc|locrian|exp|none)$/i;
const KEY_SETTING = /^\w+=\S+$/;
const WHITESPACE = /\s+/;

/**
 * One-line ABC set back on lines: the information fields before `K:` (an uppercase letter and a colon) one per
 * line, then `K:` with its key, then the music. The key is one token (`G`, `Gmaj`, `F#m`), followed by a mode
 * (`K:D dor`) and `name=value` settings (`clef=bass`) when they are there; the rest is the music. Text with no
 * `K:` gets `K:C` after its leading fields (`M:3/4`, each one token): abc2svg draws nothing without a key line.
 */
export function oneLineAbc(abc: string): string {
  const k = K_FIELD.exec(abc);
  if (!k) {
    return withDefaultKey(abc);
  }
  const header = abc.slice(0, k.index).trim();
  const after = abc.slice(k.index + k[0].length).trim();
  const tokens = after.split(WHITESPACE).filter((t) => t !== "");
  let keyTokens = tokens.length > 0 ? 1 : 0;
  while (keyTokens < tokens.length && (KEY_MODE.test(tokens[keyTokens]) || KEY_SETTING.test(tokens[keyTokens]))) {
    keyTokens += 1;
  }
  const lines = header === "" ? [] : header.split(FIELD_START);
  lines.push(`K:${tokens.slice(0, keyTokens).join(" ")}`);
  const music = after.slice(keyEnd(after, keyTokens)).trim();
  if (music !== "") {
    lines.push(music);
  }
  return lines.join("\n");
}

const FIELD_TOKEN = /^[A-Z]:\S+$/;

/** One-line ABC with no `K:`: its leading one-token fields on their own lines, then `K:C`, then the music. */
function withDefaultKey(abc: string): string {
  const tokens = abc.split(WHITESPACE).filter((t) => t !== "");
  let fields = 0;
  while (fields < tokens.length && FIELD_TOKEN.test(tokens[fields])) {
    fields += 1;
  }
  const lines = [...tokens.slice(0, fields), "K:C"];
  const music = abc.trim().slice(keyEnd(abc.trim(), fields)).trim();
  if (music !== "") {
    lines.push(music);
  }
  return lines.join("\n");
}

/** Where the first `count` whitespace-separated tokens of `text` end, so the music keeps its own spacing. */
function keyEnd(text: string, count: number): number {
  const re = /\S+/g;
  let end = 0;
  for (let i = 0; i < count; i += 1) {
    const m = re.exec(text);
    if (!m) {
      break;
    }
    end = m.index + m[0].length;
  }
  return end;
}

/** The text before a block's `:::abc`, as the paragraph markdown-it would have made of it. */
function pushParagraph(state: StateBlock, text: string, line: number): void {
  const open = state.push("paragraph_open", "p", 1);
  open.map = [line, line + 1];
  const inline = state.push("inline", "", 0);
  inline.content = text;
  inline.map = [line, line + 1];
  inline.children = [];
  state.push("paragraph_close", "p", -1);
}

export function abcBlockRule(md: MarkdownIt): void {
  md.block.ruler.before(
    "fence",
    ABC_BLOCK,
    (state, startLine, endLine, silent) => {
      const line = lineAt(state, startLine);
      const at = openerAt(line);
      if (at < 0) {
        return false;
      }
      const prefix = line.slice(0, at).trim();
      const oneLine = oneLineContent(line.slice(at));
      let close = startLine;
      if (oneLine === null) {
        close = startLine + 1;
        while (close < endLine && lineAt(state, close).trim() !== ":::") {
          close += 1;
        }
        if (close >= endLine) {
          return false;
        }
      }
      if (silent) {
        return true;
      }
      if (prefix !== "") {
        pushParagraph(state, prefix, startLine);
      }
      const token = state.push(ABC_BLOCK, "", 0);
      token.block = true;
      token.content =
        oneLine === null
          ? Array.from({ length: close - startLine - 1 }, (_, i) => lineAt(state, startLine + 1 + i)).join("\n")
          : oneLineAbc(oneLine);
      token.map = [startLine, close + 1];
      state.line = close + 1;
      return true;
    },
    { alt: ["paragraph", "reference", "blockquote"] },
  );
}

const X_LINE = /^X:/m;
const K_LINE = /^K:/m;
const T_LINE = /^T:/m;

/**
 * The text abc2svg draws for a block, on the page and in print: the app's fonts and directives, as the score view
 * draws, with no room above the music. abc2svg leaves room above a drawing (`%%topspace`) and before the first
 * staff (`%%musicspace`); a block sits in running text, where that showed as an empty band. A titled block keeps the
 * room under its title. `fonts` names the faces (the app's by default); a title face given there replaces the
 * tradition's.
 */
export function abcBlockTune(abc: string, fonts: BlockFonts = DEFAULT_FONTS): string {
  return abcBlockTuneLines(abc, fonts).text;
}

/**
 * `abcBlockTune`, with the whole lines it inserted, in the order it inserted them, each counted in the text as it was
 * before that insertion (`sourceLine` undoes them). The title font is set on its own line, which keeps its place.
 */
export function abcBlockTuneLines(
  abc: string,
  fonts: BlockFonts = DEFAULT_FONTS,
): { readonly text: string; readonly insertions: readonly LineInsertion[] } {
  const insertions: LineInsertion[] = [];
  // abcjs drew a tune with a K: line and no X: line; abc2svg draws nothing before an X: line.
  const numbered = !(X_LINE.test(abc) || !K_LINE.test(abc));
  if (numbered) {
    insertions.push({ at: 0, count: 1 });
  }
  const tune = numbered ? `X:1\n${abc}` : abc;
  const room = T_LINE.test(abc) ? "%%topspace 0" : "%%topspace 0\n%%musicspace 0";
  const { text: withDirectives, inserted } = ensureAbcDirectivesLines(tune, abcDirectivesFor(fonts));
  if (inserted) {
    insertions.push(inserted);
  }
  insertions.push({ at: 0, count: room.split("\n").length });
  const text = `${room}\n${fonts.title === null ? applyTitleFontForFamily(withDirectives, tuneFamily(abc)) : withDirectives}`;
  return { text, insertions };
}

/**
 * The line of the text before `insertions` that line `line` (0-based) of the text after them comes from, or null for
 * an inserted line.
 */
export function sourceLine(insertions: readonly LineInsertion[], line: number): number | null {
  let at = line;
  for (let i = insertions.length - 1; i >= 0; i--) {
    const { at: start, count } = insertions[i];
    if (at >= start + count) {
      at -= count;
    } else if (at >= start) {
      return null;
    }
  }
  return at;
}
