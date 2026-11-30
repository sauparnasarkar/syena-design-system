/**
 * The widest string of a column, found without measuring every cell on the canvas. Measuring every cell costs time in proportion to the rows: tens of thousands of
 * rows take a visible part of a second, and more under a throttled processor.
 *
 * Two kinds of string. A *plain* string is drawn character by character (Latin, Greek, Cyrillic, Chinese, Japanese and Korean text, digits, punctuation and
 * single symbols), so its width is its characters' widths summed, each character measured once in the column's face, plus the kerning between neighbouring pairs
 * (which narrows or widens), each distinct pair measured once. That estimate differs from the drawn width only by a hair. The plain strings are taken widest estimate
 * first and measured whole in batches; once the next string's estimate is no more than the widest measured width (plus a hair for rounding), none left can be wider
 * and the search stops. Any other string is *shaped*: letters that join (Arabic, Hebrew, Indic and South-East Asian
 * scripts), marks and accents that combine, emoji joined into one glyph. Its width is not the sum of its parts, so every shaped string is measured whole.
 */

/** How many strings are measured at a time when searching by estimate. */
export const BATCH_SIZE = 20;

/**
 * A column with this many distinct plain strings or fewer is measured exactly: every one of them whole. Almost every table is one. Above it the estimate decides which
 * strings are measured, and a string whose ligatures or kerning differ from the estimate by several percent (a long run of one letter that the face joins) can be
 * missed; the slack added to every column covers part of that.
 */
export const EXACT_LIMIT = 500;

const PLAIN = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{N}\p{P}\p{S}\p{Zs}]*$/u;
// Symbols that combine with their neighbour: a skin tone, a flag's regional indicators, an emoji's tag characters.
const COMBINING_SYMBOL = /[\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{E0020}-\u{E007F}]/u;

/** Whether a string is drawn character by character, so that its width is the sum of its characters', less kerning. */
export function isPlain(text: string): boolean {
  return PLAIN.test(text) && !COMBINING_SYMBOL.test(text);
}

/** A string's width as the sum of its characters' widths, plus the kerning of each neighbouring pair when it is given. */
export function summedWidth(text: string, widthOf: (character: string) => number, pairAdjust?: (previous: string, next: string) => number): number {
  let width = 0;
  let previous = '';
  for (const character of text) {
    width += widthOf(character);
    if (pairAdjust && previous) width += pairAdjust(previous, character);
    previous = character;
  }
  return width;
}

export interface WidestOptions {
  /** Each character's own width, for ranking the plain strings. */
  widthOf: (character: string) => number;
  /** How much wider (or narrower, when negative) a pair of neighbouring characters is drawn than the two on their own: the face's kerning. */
  pairAdjust?: (previous: string, next: string) => number;
  /** The true widths of some strings, in order, as drawn (one layout for a batch where the measure is the page's). */
  measure: (texts: string[]) => number[];
}

const maximum = (widths: number[], from: number) => widths.reduce((most, width) => (width > most ? width : most), from);

/**
 * The width of the widest of some strings. Every shaped string is measured whole. Plain strings are all measured whole when there are `EXACT_LIMIT` or fewer; above
 * that, widest estimate first, until the next one's estimate cannot beat the widest measured so far, which measures a handful of strings when estimates and true
 * widths agree and never spreads the strings into a call, so any number of them is safe.
 */
export function widestWidth(texts: Iterable<string>, { widthOf, pairAdjust, measure }: WidestOptions): number {
  const plain: Array<{ text: string; sum: number }> = [];
  const shaped: string[] = [];
  for (const text of new Set(texts)) {
    if (text === '') continue;
    if (isPlain(text)) plain.push({ text, sum: summedWidth(text, widthOf, pairAdjust) });
    else shaped.push(text);
  }
  let widest = 0;
  for (let at = 0; at < shaped.length; at += BATCH_SIZE) widest = maximum(measure(shaped.slice(at, at + BATCH_SIZE)), widest);
  if (plain.length <= EXACT_LIMIT) return plain.length ? maximum(measure(plain.map((entry) => entry.text)), widest) : widest;
  plain.sort((a, b) => b.sum - a.sum);
  let at = 0;
  while (at < plain.length && plain[at].sum > widest * 1.005 + 1) {
    const batch = plain.slice(at, at + BATCH_SIZE);
    widest = maximum(measure(batch.map((entry) => entry.text)), widest);
    at += BATCH_SIZE;
  }
  return widest;
}

// Neither Chinese, Japanese nor Korean characters kern, and their pairs are too many to measure.
const NO_KERNING = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/**
 * How much wider a pair of neighbouring characters is than the two on their own, measured once for each distinct pair. A pair with a Chinese, Japanese or Korean
 * character is not looked up or stored at all: there are very many of them and they do not kern.
 */
export function pairAdjuster(advance: (character: string) => number, measurePair: (pair: string) => number): (previous: string, next: string) => number {
  // Pairs of ASCII characters, which are nearly all of them in a wide table of figures, are kept in a flat table (unknown until measured): a lookup is an array read.
  const ascii = new Float64Array(128 * 128).fill(Number.NaN);
  const known = new Map<string, Map<string, number>>();
  return (previous, next) => {
    const a = previous.length === 1 ? previous.charCodeAt(0) : 128;
    const b = next.length === 1 ? next.charCodeAt(0) : 128;
    if (a < 128 && b < 128) {
      const at = a * 128 + b;
      const adjust = ascii[at];
      if (adjust === adjust) return adjust;
      return (ascii[at] = measurePair(previous + next) - advance(previous) - advance(next));
    }
    if (NO_KERNING.test(previous) || NO_KERNING.test(next)) return 0;
    let row = known.get(previous);
    if (!row) { row = new Map(); known.set(previous, row); }
    let adjust = row.get(next);
    if (adjust === undefined) {
      adjust = measurePair(previous + next) - advance(previous) - advance(next);
      row.set(next, adjust);
    }
    return adjust;
  };
}

/** The distinct words of some strings, split at spaces as a header or a label wraps. */
export function distinctWords(texts: Iterable<string>): Set<string> {
  const words = new Set<string>();
  for (const text of texts) for (const word of text.split(/\s+/)) if (word) words.add(word);
  return words;
}
