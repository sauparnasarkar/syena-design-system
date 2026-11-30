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

  it('keeps no more than a bounded number of formatters, dropping the oldest', () => {
    const real = Intl.NumberFormat;
    let built = 0;
    vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (this: unknown, ...args: ConstructorParameters<typeof Intl.NumberFormat>) {
      built += 1;
      return new real(...args);
    } as unknown as typeof Intl.NumberFormat);
    const locale = (i: number) => `en-US-x-t${i}`;
    for (let i = 0; i < 100; i += 1) formatFigure(1, { locale: locale(i) });
    expect(built).toBe(100);
    // The latest are still kept...
    formatFigure(1, { locale: locale(99) });
    expect(built).toBe(100);
    // ...and the oldest have been dropped, so they are built again.
    formatFigure(1, { locale: locale(0) });
    expect(built).toBe(101);
  });
});
