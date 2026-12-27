import { type CanonicalOffset, canonicalOffset, type RenderedOffset, renderedOffset } from "./offsets.js";

/** `length` characters inserted in front of the input character at `at`. */
export type SourceInsertion = { at: number; length: number };

/** The `length` input characters from `at` cut out. */
export type SourceRemoval = { at: number; length: number };

/**
 * "lineEnd" cuts the `\r` of each `\r\n` as "remove" does, except that an offset at the gap maps back before the
 * cut `\r`: a line's last element ends there, and nothing starts on a `\n`.
 */
type Step = { readonly kind: "insert" | "remove" | "lineEnd"; readonly spans: readonly SourceInsertion[] };

/**
 * Maps character offsets between a source and a copy of it changed by insertions (ornaments, note-name lyric
 * lines) and removals (hidden parts), possibly through several such steps. "Canonical" is the stored source,
 * "rendered" the string abcjs parsed. A boundary that sits exactly where text was inserted maps to the start of
 * the inserted text, so a note whose graces were written in front of it keeps abcjs's `startChar` (which covers
 * the graces), and an `endChar` stays before the next note's graces. A position inside removed text maps to
 * where the removal left a gap.
 */
export class SourceOffsets {
  static readonly identity = new SourceOffsets([]);

  /** Each step's spans, in the coordinates of that step's input, sorted by position and never overlapping. */
  readonly #steps: readonly Step[];

  private constructor(steps: readonly Step[]) {
    this.#steps = steps;
  }

  static of(insertions: readonly SourceInsertion[]): SourceOffsets {
    return SourceOffsets.step("insert", insertions);
  }

  static removing(removals: readonly SourceRemoval[]): SourceOffsets {
    return SourceOffsets.step("remove", removals);
  }

  /** From `text` to the same text with every `\r\n` written `\n`, the text abcjs counts its offsets in. */
  static lineEndings(text: string): SourceOffsets {
    return SourceOffsets.step(
      "lineEnd",
      [...text.matchAll(/\r\n/g)].map((m) => ({ at: m.index, length: 1 })),
    );
  }

  private static step(kind: Step["kind"], spans: readonly SourceInsertion[]): SourceOffsets {
    const kept = spans.filter((i) => i.length > 0);
    if (kept.length === 0) return SourceOffsets.identity;
    return new SourceOffsets([{ kind, spans: [...kept].sort((a, b) => a.at - b.at) }]);
  }

  get isIdentity(): boolean {
    return this.#steps.length === 0;
  }

  toRendered(canonical: CanonicalOffset): RenderedOffset {
    let c: number = canonical;
    for (const step of this.#steps)
      c = step.kind === "insert" ? insertForward(step.spans, c) : removeForward(step.spans, c);
    return renderedOffset(c);
  }

  /** False for a stored position whose text was removed (a hidden part's note): it has no rendered place. */
  keeps(canonical: CanonicalOffset): boolean {
    let c: number = canonical;
    for (const step of this.#steps) {
      if (step.kind === "remove" && step.spans.some((cut) => c >= cut.at && c < cut.at + cut.length)) return false;
      c = step.kind === "insert" ? insertForward(step.spans, c) : removeForward(step.spans, c);
    }
    return true;
  }

  /** A position inside inserted text maps to where it was inserted. */
  toCanonical(rendered: RenderedOffset): CanonicalOffset {
    let r: number = rendered;
    for (let s = this.#steps.length - 1; s >= 0; s--) {
      const step = this.#steps[s];
      r = step.kind === "insert" ? insertBack(step.spans, r) : removeBack(step.spans, r, step.kind === "lineEnd");
    }
    return canonicalOffset(r);
  }
}

function insertForward(spans: readonly SourceInsertion[], input: number): number {
  let shift = 0;
  for (const ins of spans) {
    if (ins.at >= input) break;
    shift += ins.length;
  }
  return input + shift;
}

function insertBack(spans: readonly SourceInsertion[], output: number): number {
  let shift = 0;
  for (const ins of spans) {
    const start = ins.at + shift;
    if (output < start) break;
    if (output < start + ins.length) return ins.at;
    shift += ins.length;
  }
  return output - shift;
}

function removeForward(spans: readonly SourceRemoval[], input: number): number {
  let shift = 0;
  for (const cut of spans) {
    if (input < cut.at) break;
    if (input < cut.at + cut.length) return cut.at - shift;
    shift += cut.length;
  }
  return input - shift;
}

/** An output offset at a gap maps to the first kept input character after the removed text, or, `before`, to the removed text's start. */
function removeBack(spans: readonly SourceRemoval[], output: number, before: boolean): number {
  let shift = 0;
  for (const cut of spans) {
    if (before ? output <= cut.at - shift : output < cut.at - shift) break;
    shift += cut.length;
  }
  return output + shift;
}
