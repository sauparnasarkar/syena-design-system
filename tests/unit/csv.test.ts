import { describe, expect, it } from 'vitest';
import { neutraliseCsvCell } from '../../src/lib/csv';

describe('neutraliseCsvCell', () => {
  it('puts an apostrophe before text a spreadsheet would run as a formula', () => {
    for (const text of ['=SUM(A1:A9)', '+1+1', '@cmd', '-1+cmd|\'/C calc\'!A1', '=HYPERLINK("http://example.com","x")', '  =1+1', '\t=1+1', '-A1', '+9.0%+cmd']) {
      expect(neutraliseCsvCell(text)).toBe(`'${text}`);
    }
  });

  it('leaves ordinary text and a plain signed number as they are', () => {
    for (const text of ['Total emissions', '12.5', '', 'a=b', '−16.9%', '-12.5', '-$3', '-1,234.50', '-4%', '-1e-7', '-.5', '-3pp', '+9.0%', '+12', 'x-1']) {
      expect(neutraliseCsvCell(text)).toBe(text);
    }
  });

  it('writes nothing for a missing value', () => {
    expect(neutraliseCsvCell(null)).toBe('');
    expect(neutraliseCsvCell(undefined)).toBe('');
  });
});
