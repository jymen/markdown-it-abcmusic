/**
 * Source offsets, branded by the text they index (docs/SCORE-ENGINE.md, section 3.1).
 *
 * The engine parses the rendered source: the stored source with ornaments and
 * note-name lines inserted and hidden parts removed. Every offset it reports
 * indexes that text. Anything that writes into the stored source, or stores a
 * position, needs the canonical offset instead (docs/ORNAMENT-LAYER.md), and
 * `SourceOffsets` is the one converter between the two. Both are numbers at run
 * time; the brands make passing one where the other is wanted a type error.
 */

declare const rendered: unique symbol;
declare const canonical: unique symbol;

/** An offset into the text the engine parsed. What every engine result carries. */
export type RenderedOffset = number & { readonly [rendered]: true };
/** An offset into the stored source. What gets written or stored. */
export type CanonicalOffset = number & { readonly [canonical]: true };

/** Half-open [start, end) span of rendered source. */
export interface SourceSpan {
  readonly start: RenderedOffset;
  readonly end: RenderedOffset;
}

/** Marks a raw engine offset (abcjs's `startChar`/`endChar`) as rendered. Call it where the number leaves the engine. */
export const renderedOffset = (offset: number): RenderedOffset => offset as RenderedOffset;

/** Marks an offset read from the stored source, or from storage, as canonical. */
export const canonicalOffset = (offset: number): CanonicalOffset => offset as CanonicalOffset;

export const sourceSpan = (start: number, end: number): SourceSpan => ({
  start: renderedOffset(start),
  end: renderedOffset(end),
});
