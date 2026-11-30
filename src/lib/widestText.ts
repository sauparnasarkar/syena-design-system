/**
 * Which strings of a column can be the widest, so that only those are measured whole on the canvas. Measuring every cell costs time in proportion to the rows:
 * tens of thousands of rows take a visible part of a second, and more under a throttled processor.
 *
 * Two kinds of string. A *plain* string is drawn character by character (Latin, Greek, Cyrillic, Chinese, Japanese and Korean text, digits, punctuation and
 * single symbols), so its width is the sum of its characters' widths, each measured once in the column's face, apart from kerning of a pixel or two: the plain
 * strings of greatest summed width are the candidates. Any other string is *shaped*: letters that join (Arabic, Hebrew, Indic and South-East Asian scripts), marks
 * and accents that combine, emoji joined into one glyph. Its width is not the sum of its parts, and no sum is a safe bound, so every shaped string is a
 * candidate and is measured whole.
 */

/** How many plain strings a column's width is measured from. */
export const SAMPLE_SIZE = 20;

const PLAIN = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{N}\p{P}\p{S}\p{Zs}]*$/u;
// Symbols that combine with their neighbour: a skin tone, a flag's regional indicators, an emoji's tag characters.
const COMBINING_SYMBOL = /[\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{E0020}-\u{E007F}]/u;

/** Whether a string is drawn character by character, so that its width is the sum of its characters'. */
export function isPlain(text: string): boolean {
  return PLAIN.test(text) && !COMBINING_SYMBOL.test(text);
}

/** A string's width as the sum of its characters' widths. */
export function summedWidth(text: string, widthOf: (character: string) => number): number {
  let width = 0;
  for (const character of text) width += widthOf(character);
  return width;
}

/** The `limit` distinct strings of greatest summed width, widest first. Empty strings are not candidates. */
function widestPlain(texts: Iterable<string>, widthOf: (character: string) => number, limit: number): string[] {
  const best: Array<{ text: string; width: number }> = [];
  let floor = -1;
  for (const text of texts) {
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

/**
 * The strings to measure whole to find a column's widest: every shaped string, and the `limit` plain strings of greatest summed width. A string that is short in
 * characters but wide in pixels ("MMMM") ranks above a longer one of narrow letters, because the ranking is by width and not by length.
 */
export function widestCandidates(texts: Iterable<string>, widthOf: (character: string) => number, limit: number = SAMPLE_SIZE): string[] {
  const plain: string[] = [];
  const shaped: string[] = [];
  for (const text of new Set(texts)) {
    if (text === '') continue;
    (isPlain(text) ? plain : shaped).push(text);
  }
  return [...shaped, ...widestPlain(plain, widthOf, limit)];
}

/** The distinct words of some strings, split at spaces as a header or a label wraps. */
export function distinctWords(texts: Iterable<string>): Set<string> {
  const words = new Set<string>();
  for (const text of texts) for (const word of text.split(/\s+/)) if (word) words.add(word);
  return words;
}
