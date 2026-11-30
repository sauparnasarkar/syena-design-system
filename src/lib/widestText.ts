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

// Printable ASCII is all plain, and nearly all of a wide table: a test this cheap comes first, since the one below takes a microsecond a string.
const ASCII = /^[\x20-\x7e]*$/;

/** Whether a string is drawn character by character, so that its width is the sum of its characters', less kerning. */
export function isPlain(text: string): boolean {
  return ASCII.test(text) || (PLAIN.test(text) && !COMBINING_SYMBOL.test(text));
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

/** Flat tables for the characters of printable ASCII, nearly all of a wide table: a width or a kerning pair is an array read, not a function call. */
export interface AsciiTables {
  /** Each character's own width, indexed by its code. */
  widths: Float64Array;
  /** How much wider a pair is than its two characters on their own, indexed by `previous * 128 + next`; NaN until it has been measured. */
  pairs: Float64Array;
  /** Measures the pair of codes, stores it in `pairs` and returns it. */
  fillPair: (previous: number, next: number) => number;
}

export interface WidestOptions {
  /** Each character's own width, for ranking the plain strings. */
  widthOf: (character: string) => number;
  /** How much wider (or narrower, when negative) a pair of neighbouring characters is drawn than the two on their own: the face's kerning. */
  pairAdjust?: (previous: string, next: string) => number;
  /** The same widths and pairs as flat tables for printable ASCII, which makes ranking a wide table several times faster. Without it `widthOf` and `pairAdjust` do it. */
  ascii?: AsciiTables;
  /** The true widths of some strings, in order, as drawn (one layout for a batch where the measure is the page's). */
  measure: (texts: string[]) => number[];
}

const maximum = (widths: number[], from: number) => widths.reduce((most, width) => (width > most ? width : most), from);

/** The estimate of a string's width: its characters' widths and the kerning of its neighbouring pairs. */
function estimator({ widthOf, pairAdjust, ascii }: WidestOptions): (text: string) => number {
  const general = (text: string) => summedWidth(text, widthOf, pairAdjust);
  if (!ascii) return general;
  const { widths, pairs, fillPair } = ascii;
  return (text) => {
    let sum = 0;
    let previous = -1;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 32 || code > 126) return general(text);
      sum += widths[code];
      if (previous >= 0) {
        let pair = pairs[previous * 128 + code];
        if (pair !== pair) pair = fillPair(previous, code);
        sum += pair;
      }
      previous = code;
    }
    return sum;
  };
}

/**
 * The width of the widest of some strings. Every shaped string is measured whole. Plain strings are all measured whole when there are `EXACT_LIMIT` or fewer
 * distinct ones; above that they are ranked by estimate and measured widest first, until the next one's estimate cannot beat the widest measured so far, which
 * measures a handful of strings when estimates and true widths agree. No number of strings is ever spread into a call.
 */
export function widestWidth(texts: Iterable<string>, options: WidestOptions): number {
  const { measure } = options;
  // Few distinct strings, the usual column: every one of them is measured. Counting stops as soon as there are more than the limit, so a column of many is not hashed whole.
  const distinct = new Set<string>();
  for (const text of texts) {
    if (text === '') continue;
    distinct.add(text);
    if (distinct.size > EXACT_LIMIT) break;
  }
  if (distinct.size <= EXACT_LIMIT) {
    const all = [...distinct];
    return all.length ? measure(all).reduce((most, width) => (width > most ? width : most), 0) : 0;
  }
  // Many distinct strings: the shaped ones all, and the plain ones widest estimate first, in the few that can be the widest.
  const estimate = estimator(options);
  const shaped = new Set<string>();
  let keep = BATCH_SIZE * 2;
  for (;;) {
    let buffer: Array<{ text: string; width: number }> = [];
    let floor = -Infinity;
    let plainCount = 0;
    const trim = () => {
      buffer.sort((a, b) => b.width - a.width);
      const seen = new Set<string>();
      buffer = buffer.filter((entry) => !seen.has(entry.text) && seen.add(entry.text)).slice(0, keep);
      if (buffer.length >= keep) floor = buffer[keep - 1].width;
    };
    for (const text of texts) {
      if (text === '') continue;
      if (!ASCII.test(text) && !isPlain(text)) { shaped.add(text); continue; }
      plainCount += 1;
      const width = estimate(text);
      if (width < floor) continue;
      buffer.push({ text, width });
      if (buffer.length >= keep * 2) trim();
    }
    trim();
    let widest = 0;
    const toMeasure = [...shaped];
    for (let at = 0; at < toMeasure.length; at += BATCH_SIZE) widest = maximum(measure(toMeasure.slice(at, at + BATCH_SIZE)), widest);
    let at = 0;
    while (at < buffer.length && buffer[at].width > widest * 1.005 + 1) {
      widest = maximum(measure(buffer.slice(at, at + BATCH_SIZE).map((entry) => entry.text)), widest);
      at += BATCH_SIZE;
    }
    // The ranked list ran out while the strings left (all at or below its last estimate) could still beat the widest: take more of them.
    if (at >= buffer.length && buffer.length >= keep && floor > widest * 1.005 + 1 && keep < plainCount) { keep *= 4; continue; }
    return widest;
  }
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
