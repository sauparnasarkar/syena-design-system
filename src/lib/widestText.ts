/**
 * Which strings of a column can be the widest, so that only those are measured whole on the canvas. Measuring every cell costs time in proportion to the rows:
 * tens of thousands of rows take a visible part of a second, and more under a throttled processor.
 *
 * Strings are ranked by the sum of their characters' own widths, each character measured once in the face the column is drawn in (a column has a few hundred
 * distinct characters at most, however many rows). The sum differs from the true width only by kerning, so the true widest string is always among the first few.
 */

/** How many strings a column's width is measured from. */
export const SAMPLE_SIZE = 20;

/** A string's width as the sum of its characters' widths. */
export function summedWidth(text: string, widthOf: (character: string) => number): number {
  let width = 0;
  for (const character of text) width += widthOf(character);
  return width;
}

/** The `limit` distinct strings of greatest summed width, widest first. Empty strings are not candidates. */
export function widestSample(texts: Iterable<string>, widthOf: (character: string) => number, limit: number = SAMPLE_SIZE): string[] {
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
