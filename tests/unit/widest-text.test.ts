import { describe, expect, it } from 'vitest';
import { distinctWords, isPlain, SAMPLE_SIZE, summedWidth, widestCandidates } from '../../src/lib/widestText';

// A face in which a few characters are wide and most are narrow, as a real one is (the numbers are in em).
const widths: Record<string, number> = { W: 1.0, M: 0.9, i: 0.25, l: 0.25, '日': 1.0, '1': 0.55 };
const widthOf = (character: string) => widths[character] ?? 0.55;
const family = '👩‍👩‍👧‍👦';
const arabic = 'ب'.repeat(20);

describe('isPlain', () => {
  it('takes text drawn character by character as plain', () => {
    for (const text of ['Growth Fund of Example', 'Δ Value ($)', 'Москва', '日本語', '12,345.6', '−1.5%', '😀']) expect(isPlain(text)).toBe(true);
  });

  it('takes joined, combining and contextually shaped text as shaped', () => {
    for (const text of [family, arabic, 'שלום', 'हिन्दी', 'ไทย', '👍🏽', '🇮🇳', 'é']) expect(isPlain(text)).toBe(false);
  });
});

describe('widestCandidates', () => {
  it('keeps a value that is short in characters but wide in pixels over longer ones of narrow letters', () => {
    const narrow = Array.from({ length: 60 }, (_, i) => `illilliilli${String(i).padStart(2, 'l')}`);
    const sample = widestCandidates([...narrow, 'MMMMMMMM'], widthOf);
    expect(sample).toHaveLength(SAMPLE_SIZE);
    expect(sample).toContain('MMMMMMMM');
    const byLength = [...new Set([...narrow, 'MMMMMMMM'])].sort((a, b) => b.length - a.length).slice(0, SAMPLE_SIZE);
    expect(byLength).not.toContain('MMMMMMMM');
  });

  it('keeps a wide word that arrives after a full sample of strings of a wide script', () => {
    const script = Array.from({ length: 26 }, (_, i) => `日日日日日日日日日日日${String.fromCharCode(97 + i)}`);
    expect(new Set(script).size).toBe(26);
    const sample = widestCandidates([...script, 'WWWWWWWWWWWWWWW'], widthOf);
    expect(sample).toHaveLength(SAMPLE_SIZE);
    expect(sample).toContain('WWWWWWWWWWWWWWW');
  });

  it('measures every joined-emoji string whole, so twenty of them cannot displace a wider word', () => {
    const shaped = Array.from({ length: 20 }, (_, i) => `${family.repeat(6)}${String(i).padStart(2, '0')}`);
    const sample = widestCandidates([...shaped, 'W'.repeat(20)], widthOf);
    for (const text of shaped) expect(sample).toContain(text);
    expect(sample).toContain('W'.repeat(20));
  });

  it('measures every string of a script that joins its letters whole, so twenty of them cannot displace a wider word', () => {
    const joined = Array.from({ length: 20 }, (_, i) => `${arabic}${String(i).padStart(2, '0')}`);
    const sample = widestCandidates([...joined, 'W'.repeat(18)], widthOf);
    for (const text of joined) expect(sample).toContain(text);
    expect(sample).toContain('W'.repeat(18));
  });

  it('ranks by what a custom format wrote, not by whether it looks like a number', () => {
    expect(widestCandidates(['111111111', 'WWWWWWWW', '1'], widthOf, 1)).toEqual(['WWWWWWWW']);
  });

  it('is exact when there are fewer strings than the limit', () => {
    expect(widestCandidates(['b', 'aaa', 'b', ''], widthOf).sort()).toEqual(['aaa', 'b']);
  });

  it('measures each distinct string once however many rows have it', () => {
    expect(widestCandidates(Array.from({ length: 5000 }, () => 'Mutual fund'), widthOf)).toEqual(['Mutual fund']);
  });

  it('handles a hundred thousand strings without spreading them into a call', () => {
    const texts = Array.from({ length: 120_000 }, (_, i) => `row ${i}`);
    expect(widestCandidates(texts, widthOf)).toHaveLength(SAMPLE_SIZE);
  });

  it('asks for each character\'s width once per character of the string', () => {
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
