import { describe, expect, it } from 'vitest';
import { distinctWords, drawnUnits, SAMPLE_SIZE, summedWidth, widestSample } from '../../src/lib/widestText';

// A face in which a few characters are wide and most are narrow, as a real one is (the numbers are in em).
const family = '👩‍👩‍👧‍👦';
const widths: Record<string, number> = { W: 1.0, M: 0.9, i: 0.25, l: 0.25, '日': 1.0, '1': 0.55, [family]: 1.1 };
const widthOf = (character: string) => widths[character] ?? 0.55;

describe('widestSample', () => {
  it('keeps a value that is short in characters but wide in pixels over longer ones of narrow letters', () => {
    const narrow = Array.from({ length: 60 }, (_, i) => `illilliilli${String(i).padStart(2, 'l')}`);
    const sample = widestSample([...narrow, 'MMMMMMMM'], widthOf);
    expect(sample).toHaveLength(SAMPLE_SIZE);
    expect(sample).toContain('MMMMMMMM');
    const byLength = [...new Set([...narrow, 'MMMMMMMM'])].sort((a, b) => b.length - a.length).slice(0, SAMPLE_SIZE);
    expect(byLength).not.toContain('MMMMMMMM');
  });

  it('keeps a wide word among twenty or more strings of a script that a rough guess would rank above it', () => {
    // Twenty-six genuinely distinct strings of twelve wide-script characters (12 em), and one word of fifteen Ws (15 em): the sample is full before the word is seen.
    const script = Array.from({ length: 26 }, (_, i) => `日日日日日日日日日日日${String.fromCharCode(97 + i)}`);
    expect(new Set(script).size).toBe(26);
    const sample = widestSample([...script, 'WWWWWWWWWWWWWWW'], widthOf);
    expect(sample).toHaveLength(SAMPLE_SIZE);
    expect(sample).toContain('WWWWWWWWWWWWWWW');
  });

  it('counts a sequence drawn as one glyph once, so twenty of them do not displace a wider word', () => {
    // Six emoji families and two digits: as separate characters 6 x 7 = 42 units wide, drawn as 6 x 1.1 + 2 x 0.55 = 7.7 em; twenty distinct such strings, and a word of twenty Ws (20 em).
    const shaped = Array.from({ length: 20 }, (_, i) => `${family.repeat(6)}${String(i).padStart(2, '0')}`);
    expect(new Set(shaped).size).toBe(20);
    expect(drawnUnits(family.repeat(2))).toEqual([family, family]);
    expect(widestSample([...shaped, 'W'.repeat(20)], widthOf)).toContain('W'.repeat(20));
  });

  it('ranks by what a custom format wrote, not by whether it looks like a number', () => {
    // A numeric column whose format returns words: the narrower-looking nine-digit value is shorter on screen than eight Ws.
    expect(widestSample(['111111111', 'WWWWWWWW', '1'], widthOf, 1)).toEqual(['WWWWWWWW']);
  });

  it('is exact when there are fewer strings than the limit', () => {
    expect(widestSample(['b', 'aaa', 'b', ''], widthOf)).toEqual(['aaa', 'b']);
  });

  it('measures each distinct string once however many rows have it', () => {
    expect(widestSample(Array.from({ length: 5000 }, () => 'Mutual fund'), widthOf)).toEqual(['Mutual fund']);
  });

  it('handles a hundred thousand strings without spreading them into a call', () => {
    const texts = Array.from({ length: 120_000 }, (_, i) => `row ${i}`);
    expect(widestSample(texts, widthOf)).toHaveLength(SAMPLE_SIZE);
  });

  it('asks for each character\'s width only as often as the string has characters', () => {
    let asked = 0;
    summedWidth('abc', (character) => { asked += 1; return character.length; });
    expect(asked).toBe(3);
  });
});

describe('distinctWords', () => {
  it('splits at spaces and drops repeats', () => {
    expect([...distinctWords(['Mutual fund', 'Index fund', ''])].sort()).toEqual(['Index', 'Mutual', 'fund']);
  });
});
