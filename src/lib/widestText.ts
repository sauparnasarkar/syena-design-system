/**
 * Which strings of a column can be the widest, so that only those are measured on the canvas. Measuring every cell costs time in proportion to the rows: tens of
 * thousands of rows take a visible part of a second, and more under a throttled processor.
 */

/** How many strings a column's width is measured from. */
export const SAMPLE_SIZE = 20;

/** Narrow glyphs and wide glyphs, relative to an average letter of the interface face. A rough guide that picks the candidates; the canvas measures them exactly. */
const NARROW = new Set("iljtfI.,:;'!|()[] \"");
const WIDE = new Set('mwMW@%#&—–');

/** A cheap estimate of a string's width in average-letter units. */
export function estimateWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x2e80) width += 2;
    else if (NARROW.has(char)) width += 0.45;
    else if (WIDE.has(char)) width += 1.5;
    else if (code >= 65 && code <= 90) width += 1.15;
    else width += 1;
  }
  return width;
}

/**
 * The strings most likely to be the widest: the `limit` of them with the greatest estimated width, the longer first when the estimate is equal. A string that is
 * short in characters but wide in pixels ("MMMM") ranks with, and above, a longer one of narrow letters ("illilli").
 */
export function widestSample(texts: Iterable<string>, limit: number = SAMPLE_SIZE): string[] {
  const best: Array<{ text: string; width: number }> = [];
  let floor = -1;
  for (const text of new Set(texts)) {
    if (text === '') continue;
    const width = estimateWidth(text);
    if (best.length >= limit && width < floor) continue;
    best.push({ text, width });
    if (best.length >= limit * 2) {
      best.sort((a, b) => b.width - a.width || b.text.length - a.text.length);
      best.length = limit;
      floor = best[limit - 1].width;
    }
  }
  best.sort((a, b) => b.width - a.width || b.text.length - a.text.length);
  return best.slice(0, limit).map((entry) => entry.text);
}

/**
 * The strings of a numeric column that can be the widest. The figure face gives every digit one width, so the longest numbers are the widest, and only the
 * punctuation in them (a minus, a point, a separator) can differ: those of the greatest length are the candidates.
 */
export function longestNumbers(texts: Iterable<string>, limit = 8): string[] {
  let longest = 0;
  const distinct = new Set<string>();
  for (const text of texts) {
    if (text.length < longest) continue;
    if (text.length > longest) { longest = text.length; distinct.clear(); }
    distinct.add(text);
  }
  return widestSample(distinct, limit);
}

/** The distinct words of some strings, split at spaces as a header or a label wraps. */
export function distinctWords(texts: Iterable<string>): Set<string> {
  const words = new Set<string>();
  for (const text of texts) for (const word of text.split(/\s+/)) if (word) words.add(word);
  return words;
}
