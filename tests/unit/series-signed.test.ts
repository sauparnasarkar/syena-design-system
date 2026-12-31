import { describe, expect, it } from 'vitest';
import type { SeriesSigned } from '../../src/components/Chart/Chart';

// The type check is the test: each `@ts-expect-error` fails `npm run typecheck` if the line below it starts to compile.
describe('the signed option', () => {
  it('takes a change with its favourable direction, or the diverging ramp', () => {
    const accepted: SeriesSigned[] = [{ kind: 'change', favorable: 'fall' }, { kind: 'change', favorable: 'rise' }, 'diverging'];
    expect(accepted).toHaveLength(3);
  });

  it('does not take a change without its favourable direction', () => {
    // @ts-expect-error a change must say which direction is favourable
    const withoutDirection: SeriesSigned = { kind: 'change' };
    // @ts-expect-error the word alone carries no direction
    const wordAlone: SeriesSigned = 'change';
    expect([withoutDirection, wordAlone]).toHaveLength(2);
  });
});
