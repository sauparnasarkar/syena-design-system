/**
 * Which strings of a column can be the widest, so that only those are measured whole on the canvas. Measuring every cell costs time in proportion to the rows:
 * tens of thousands of rows take a visible part of a second, and more under a throttled processor.
 *
 * Strings are ranked by the sum of their units' own widths, each unit (a character, or a sequence the face draws as one glyph) measured once in the face the
 * column is drawn in: a column has a few hundred distinct units at most, however many rows. The sum differs from the true width only by kerning, so the true widest
 * string is always among the first few.
 */

/** How many strings a column's width is measured from. */
export const SAMPLE_SIZE = 20;

const ordinary = /^[\x20-\x7e]*$/;
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** The units a string is drawn in: its characters, except that a sequence drawn as one glyph (an emoji family, a letter and its accent) is one unit. */
export function drawnUnits(text: string): string[] {
  if (ordinary.test(text) || !segmenter) return Array.from(text);
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/** A string's width as the sum of its units' widths. */
export function summedWidth(text: string, widthOf: (unit: string) => number): number {
  let width = 0;
  for (const unit of drawnUnits(text)) width += widthOf(unit);
  return width;
}

/** The `limit` distinct strings of greatest summed width, widest first. Empty strings are not candidates. */
export function widestSample(texts: Iterable<string>, widthOf: (unit: string) => number, limit: number = SAMPLE_SIZE): string[] {
  const best: Array<{ text: string; width: number }> = [];
  let floor = -1;
  for (const text of new Set(texts)) {
    if (text === '') continue;
    const width = summedWidth(text, widthOf);
    if (best.length >= limit && width < floor) continue;
    best.push({ text, width });
    if (best.length >= limit * 2) {
      best.sort((a, b) => b.width - a.width);
      best.length = limit;
      floor = best[limit - 1].width;
    }
  }
  best.sort((a, b) => b.width - a.width);
  return best.slice(0, limit).map((entry) => entry.text);
}

/** The distinct words of some strings, split at spaces as a header or a label wraps. */
export function distinctWords(texts: Iterable<string>): Set<string> {
  const words = new Set<string>();
  for (const text of texts) for (const word of text.split(/\s+/)) if (word) words.add(word);
  return words;
}
