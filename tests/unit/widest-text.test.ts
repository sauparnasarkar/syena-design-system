import { describe, expect, it } from 'vitest';
import { distinctWords, estimateWidth, longestNumbers, SAMPLE_SIZE, widestSample } from '../../src/lib/widestText';

describe('widestSample', () => {
  it('keeps a value that is short in characters but wide in pixels over longer ones of narrow letters', () => {
    const narrow = Array.from({ length: 60 }, (_, i) => `illilliilli${String(i).padStart(2, 'l')}`);
    const sample = widestSample([...narrow, 'MMMMMMMM']);
    expect(sample).toHaveLength(SAMPLE_SIZE);
    expect(sample).toContain('MMMMMMMM');
    // A sample of the longest in characters would have missed it: eight characters against thirteen.
    const byLength = [...new Set([...narrow, 'MMMMMMMM'])].sort((a, b) => b.length - a.length).slice(0, SAMPLE_SIZE);
    expect(byLength).not.toContain('MMMMMMMM');
  });

  it('is exact when there are fewer strings than the limit', () => {
    expect(widestSample(['b', 'aaa', 'b', ''])).toEqual(['aaa', 'b']);
  });

  it('measures each distinct string once however many rows have it', () => {
    expect(widestSample(Array.from({ length: 5000 }, () => 'Mutual fund'))).toEqual(['Mutual fund']);
  });

  it('handles a hundred thousand strings without spreading them into a call', () => {
    const texts = Array.from({ length: 120_000 }, (_, i) => `row ${i}`);
    expect(widestSample(texts)).toHaveLength(SAMPLE_SIZE);
  });

  it('ranks a wide script above narrow letters of the same length', () => {
    expect(estimateWidth('日本語日本')).toBeGreaterThan(estimateWidth('iiiii'));
  });
});

describe('longestNumbers', () => {
  it('takes the longest numbers, whatever their punctuation, and no shorter one', () => {
    const picked = longestNumbers(['1', '12', '−1,234.5', '12,345.6', '999', '1,234.5']);
    expect(picked.sort()).toEqual(['−1,234.5', '12,345.6'].sort());
  });
});

describe('distinctWords', () => {
  it('splits at spaces and drops repeats', () => {
    expect([...distinctWords(['Mutual fund', 'Index fund', ''])].sort()).toEqual(['Index', 'Mutual', 'fund']);
  });
});
