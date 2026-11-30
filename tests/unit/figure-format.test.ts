import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatFigure } from '../../src/components/Figure/Figure';

afterEach(() => vi.restoreAllMocks());

describe('formatFigure', () => {
  it('writes a number with separators, a true minus and the decimals asked for', () => {
    expect(formatFigure(1234567.891, { decimals: 1 })).toBe('1,234,567.9');
    expect(formatFigure(-12.5)).toBe('−12.5');
    expect(formatFigure(3, { signed: true })).toBe('+3');
    expect(formatFigure(2.5, { decimals: 2 })).toBe('2.50');
    expect(formatFigure('-4')).toBe('−4');
  });

  it('builds a formatter once for each locale and number of decimals, not once for each value', () => {
    const real = Intl.NumberFormat;
    let built = 0;
    vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (this: unknown, ...args: ConstructorParameters<typeof Intl.NumberFormat>) {
      built += 1;
      return new real(...args);
    } as unknown as typeof Intl.NumberFormat);
    // A locale and decimals this file has not used before, so that nothing is cached from another test.
    for (let i = 0; i < 1000; i += 1) formatFigure(i * 1.5, { decimals: 4, locale: 'de-DE' });
    for (let i = 0; i < 1000; i += 1) formatFigure(i, { decimals: 0, locale: 'de-DE' });
    expect(built).toBe(2);
  });
});
