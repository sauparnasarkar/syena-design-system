import { describe, expect, it } from 'vitest';
import { BATCH_SIZE, distinctWords, EXACT_LIMIT, type AsciiTables, isPlain, pairAdjuster, summedWidth, widestWidth } from '../../src/lib/widestText';

// A face in which a few characters are wide and most are narrow, as a real one is (the numbers are in em).
const widths: Record<string, number> = { W: 1.0, M: 0.9, i: 0.25, l: 0.25, '日': 1.0, '1': 0.55, A: 0.7, V: 0.7 };
const widthOf = (character: string) => widths[character] ?? 0.55;
/** A measure that is the summed widths, less 0.15 em for each "AV" pair (kerning), and counts how many strings it was asked for. */
const kerned = () => {
  const asked: string[] = [];
  const measure = (batch: string[]) => batch.map((text) => { asked.push(text); return summedWidth(text, widthOf) - 0.15 * (text.match(/AV/g)?.length ?? 0); });
  return { measure, asked };
};
const family = '👩‍👩‍👧‍👦';
const arabic = 'ب'.repeat(20);

describe('isPlain', () => {
  it('takes text drawn character by character as plain', () => {
    for (const text of ['Growth Fund of Example', 'Δ Value ($)', 'Москва', '日本語', '12,345.6', '−1.5%', '😀', 'é']) expect(isPlain(text)).toBe(true);
  });

  it('takes joined, combining and contextually shaped text as shaped', () => {
    for (const text of [family, arabic, 'שלום', 'हिन्दी', 'ไทย', '👍🏽', '🇮🇳', 'é']) expect(isPlain(text)).toBe(false);
  });
});

describe('widestWidth', () => {
  it('finds a value that is short in characters but wide in pixels among longer ones of narrow letters', () => {
    const narrow = Array.from({ length: 60 }, (_, i) => `illilliilli${String(i).padStart(2, 'l')}`);
    const { measure } = kerned();
    expect(widestWidth([...narrow, 'MMMMMMMM'], { widthOf, measure })).toBeCloseTo(summedWidth('MMMMMMMM', widthOf));
  });

  it('finds a wide word that arrives after many strings of a wide script', () => {
    const script = Array.from({ length: 60 }, (_, i) => `日日日日日日日日日日日${String(i).padStart(2, '0')}`);
    const { measure } = kerned();
    expect(widestWidth([...script, 'W'.repeat(20)], { widthOf, measure })).toBeCloseTo(20);
  });

  it('finds the widest string when kerning makes many strings sum wider than they draw', () => {
    // Many strings of kerned pairs sum to about 29 em but draw about 21 em; a later one without pairs sums the same and draws 28 em.
    // More strings than the exact limit, so that the search by estimate is the one under test.
    const kernedStrings = Array.from({ length: EXACT_LIMIT + 25 }, (_, i) => `${'AV'.repeat(20)}${String(i).padStart(3, '0')}`);
    const wide = `${'A'.repeat(20)}${'V'.repeat(20)}000`;
    const { measure } = kerned();
    expect(summedWidth(kernedStrings[0], widthOf)).toBeGreaterThan(summedWidth(wide, widthOf) - 0.2);
    // The one pair where the As meet the Vs is kerned too.
    expect(widestWidth([...kernedStrings, wide], { widthOf, measure })).toBeCloseTo(summedWidth(wide, widthOf) - 0.15);
  });

  it('finds the widest string when positive kerning makes it draw wider than its characters sum to', () => {
    // Many strings of a hundred Ms sum to 101.5 em and draw so; "-Q" repeated a hundred times sums to 100 em but each pair widens by 0.03 em, so it draws 103 em.
    const adjust = (previous: string, next: string) => (previous === '-' && next === 'Q' ? 0.03 : 0);
    const face = (character: string) => (character === 'M' ? 1 : 0.5);
    const measure = (batch: string[]) => batch.map((text) => summedWidth(text, face, adjust));
    const strings = [...Array.from({ length: EXACT_LIMIT + 25 }, (_, i) => `${'M'.repeat(100)}${String(i).padStart(3, '0')}`), '-Q'.repeat(100)];
    // Without the pair adjustment the search stops before the kerned string, as the sums alone cannot tell it is wider.
    expect(widestWidth(strings, { widthOf: face, measure })).toBeLessThan(103);
    expect(widestWidth(strings, { widthOf: face, pairAdjust: adjust, measure })).toBeCloseTo(103);
  });

  it('measures every shaped string whole, so twenty-five of them cannot displace a wider word', () => {
    // A joined sequence is drawn narrow (a tenth of an em a character here), though its characters summed would be wide.
    const shaped = Array.from({ length: 25 }, (_, i) => `${family.repeat(6)}${String(i).padStart(2, '0')}`);
    const asked: string[] = [];
    const measure = (batch: string[]) => batch.map((text) => { asked.push(text); return isPlain(text) ? summedWidth(text, widthOf) : text.length * 0.1; });
    expect(widestWidth([...shaped, 'W'.repeat(20)], { widthOf, measure })).toBeCloseTo(20);
    for (const text of shaped) expect(asked).toContain(text);
  });

  it('measures every string of a script that joins its letters whole', () => {
    const joined = Array.from({ length: 25 }, (_, i) => `${arabic}${String(i).padStart(2, '0')}`);
    const { measure, asked } = kerned();
    widestWidth([...joined, 'W'.repeat(18)], { widthOf, measure });
    for (const text of joined) expect(asked).toContain(text);
  });

  it('does not throw for a very large shaped column', () => {
    const many = Array.from({ length: 200_000 }, (_, i) => `اسم ${i}`);
    expect(widestWidth(many, { widthOf, measure: (batch) => batch.map((text) => text.length) })).toBe(`اسم 199999`.length);
  });

  it('measures every distinct plain string when there are few, whatever the estimate says', () => {
    // A run of one letter that the face joins draws wider than its pair estimate: here the true width is 5% more than the sum.
    const joinedRun = 'f'.repeat(200);
    const strings = [...Array.from({ length: 30 }, (_, i) => `${'W'.repeat(60)}${String(i).padStart(2, '0')}`), joinedRun];
    const drawn = (text: string) => summedWidth(text, widthOf) * (text === joinedRun ? 1.5 : 1);
    const asked: string[] = [];
    const measure = (batch: string[]) => batch.map((text) => { asked.push(text); return drawn(text); });
    expect(strings.length).toBeLessThanOrEqual(EXACT_LIMIT);
    expect(widestWidth(strings, { widthOf, measure })).toBeCloseTo(drawn(joinedRun));
    expect(asked).toHaveLength(strings.length);
  });

  it('searches by estimate above the limit, and measures a handful of strings', () => {
    const many = Array.from({ length: EXACT_LIMIT + 1 }, (_, i) => `Fund ${i}`);
    const { measure, asked } = kerned();
    widestWidth(many, { widthOf, measure });
    expect(asked.length).toBeLessThanOrEqual(BATCH_SIZE * 2);
  });

  it('stops after a handful of measurements for figures in a face that kerns digit pairs', () => {
    // Ten thousand distinct strings that begin with twenty 1s, in a face that tucks each "11" pair in by 0.1 em: without the pairs in the estimate every sum stays above
    // every measured width and every string would be measured.
    const adjust = (previous: string, next: string) => (previous === '1' && next === '1' ? -0.1 : 0);
    const strings = Array.from({ length: 10_000 }, (_, i) => `${'1'.repeat(20)}${String(i).padStart(5, '0')}`);
    const asked: string[] = [];
    const measure = (batch: string[]) => batch.map((text) => { asked.push(text); return summedWidth(text, widthOf, adjust); });
    widestWidth(strings, { widthOf, pairAdjust: adjust, measure });
    expect(asked.length).toBeLessThanOrEqual(BATCH_SIZE * 2);
    asked.length = 0;
    widestWidth(strings, { widthOf, measure });
    // Every string is measured (more than once: the search widens its list and starts again).
    expect(new Set(asked).size).toBe(strings.length);
  });

  it('measures only a handful of strings when the sums and the true widths agree', () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => `Fund ${i}`);
    const { measure, asked } = kerned();
    widestWidth(rows, { widthOf, measure });
    expect(asked.length).toBeLessThanOrEqual(BATCH_SIZE * 2);
  });

  it('ranks by what a custom format wrote, not by whether it looks like a number', () => {
    expect(widestWidth(['111111111', 'WWWWWWWW', '1'], { widthOf, measure: kerned().measure })).toBeCloseTo(8);
  });

  it('is exact when there are few strings, and ignores empty ones and repeats', () => {
    expect(widestWidth(['b', 'aaa', 'b', ''], { widthOf, measure: kerned().measure })).toBeCloseTo(summedWidth('aaa', widthOf));
    expect(widestWidth([], { widthOf, measure: kerned().measure })).toBe(0);
  });

  it('measures each distinct string once however many rows have it', () => {
    const { measure, asked } = kerned();
    widestWidth(Array.from({ length: 5000 }, () => 'Mutual fund'), { widthOf, measure });
    expect(asked).toEqual(['Mutual fund']);
  });
});

describe('widestWidth with flat ASCII tables', () => {
  const adjust = (previous: string, next: string) => (previous === 'A' && next === 'V' ? -0.15 : previous === '-' && next === 'Q' ? 0.03 : 0);
  const tables = (): AsciiTables => {
    const widthsTable = new Float64Array(128);
    for (let code = 32; code < 127; code += 1) widthsTable[code] = widthOf(String.fromCharCode(code));
    const pairs = new Float64Array(128 * 128).fill(Number.NaN);
    return { widths: widthsTable, pairs, fillPair: (previous, next) => (pairs[previous * 128 + next] = adjust(String.fromCharCode(previous), String.fromCharCode(next))) };
  };
  const strings = Array.from({ length: EXACT_LIMIT + 400 }, (_, i) => `${'AV'.repeat(i % 7)}${'M'.repeat(i % 5)}${'-Q'.repeat(i % 3)}${String(i).padStart(4, '0')}`);

  it('finds the same widest string as the functions do', () => {
    const measure = (batch: string[]) => batch.map((text) => summedWidth(text, widthOf, adjust));
    const withFunctions = widestWidth(strings, { widthOf, pairAdjust: adjust, measure });
    const withTables = widestWidth(strings, { widthOf, pairAdjust: adjust, ascii: tables(), measure });
    expect(withTables).toBeCloseTo(withFunctions);
  });

  it('measures a pair once, however often it occurs', () => {
    const t = tables();
    let filled = 0;
    const counted: AsciiTables = { ...t, fillPair: (previous, next) => { filled += 1; return t.fillPair(previous, next); } };
    widestWidth(strings, { widthOf, pairAdjust: adjust, ascii: counted, measure: (batch) => batch.map((text) => summedWidth(text, widthOf, adjust)) });
    expect(filled).toBeGreaterThan(0);
    expect(filled).toBeLessThan(200);
  });
});

describe('pairAdjuster', () => {
  it('measures a pair once however often it occurs', () => {
    let measured = 0;
    const adjust = pairAdjuster(() => 1, (pair) => { measured += 1; return pair.length * 1 - 0.1; });
    for (let i = 0; i < 100; i += 1) adjust('A', 'V');
    expect(measured).toBe(1);
    expect(adjust('A', 'V')).toBeCloseTo(-0.1);
  });

  it('keeps pairs of ASCII characters in a flat table and measures each once', () => {
    let measured = 0;
    const adjust = pairAdjuster((character) => character.charCodeAt(0) / 100, (pair) => { measured += 1; return pair.length * 0.5; });
    for (let i = 0; i < 1000; i += 1) adjust('1', '1');
    expect(measured).toBe(1);
    expect(adjust('1', '1')).toBeCloseTo(1 - 0.49 - 0.49);
    adjust('1', '2');
    expect(measured).toBe(2);
  });

  it('neither measures nor stores a pair with a Chinese, Japanese or Korean character', () => {
    let measured = 0;
    const adjust = pairAdjuster(() => 1, () => { measured += 1; return 2; });
    for (const pair of [['日', '本'], ['a', '日'], ['か', 'a'], ['한', '글']]) expect(adjust(pair[0], pair[1])).toBe(0);
    expect(measured).toBe(0);
  });
});

describe('distinctWords', () => {
  it('splits at spaces and drops repeats', () => {
    expect([...distinctWords(['Mutual fund', 'Index fund', ''])].sort()).toEqual(['Index', 'Mutual', 'fund']);
  });
});
