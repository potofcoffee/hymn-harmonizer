import { describe, expect, it } from 'vitest';
import {
  addExactTime,
  compareExactTime,
  createExactTime,
  exactTimeFromString,
  exactTimeToString,
  subtractExactTime,
} from '../../src/core/time.js';

describe('exact time', () => {
  it('normalizes and adds rational values without floating point loss', () => {
    const twoThirds = createExactTime(8, 12);
    const oneThird = createExactTime(1, 3);

    expect(twoThirds).toEqual({ numerator: 2, denominator: 3 });
    expect(addExactTime(twoThirds, oneThird)).toEqual({
      numerator: 1,
      denominator: 1,
    });
    expect(exactTimeToString(createExactTime(-6, 8))).toBe('-3/4');
  });

  it('compares exact values and serializes whole values losslessly', () => {
    expect(compareExactTime(createExactTime(1, 3), createExactTime(2, 6))).toBe(
      0,
    );
    expect(compareExactTime(createExactTime(2, 3), createExactTime(3, 4))).toBe(
      -1,
    );
    expect(exactTimeToString(createExactTime(5, 1))).toBe('5');
    expect(
      exactTimeFromString(exactTimeToString(createExactTime(-7, 9))),
    ).toEqual({
      numerator: -7,
      denominator: 9,
    });
  });

  it('subtracts exact values without floating point loss', () => {
    expect(
      subtractExactTime(createExactTime(1, 2), createExactTime(1, 3)),
    ).toEqual({
      numerator: 1,
      denominator: 6,
    });
    expect(
      subtractExactTime(createExactTime(1, 3), createExactTime(2, 3)),
    ).toEqual({
      numerator: -1,
      denominator: 3,
    });
  });

  it('rejects malformed rational strings', () => {
    expect(() => exactTimeFromString('1/0')).toThrowError('Invalid exact time');
    expect(() => exactTimeFromString('0.5')).toThrowError('Invalid exact time');
  });

  it.each([
    [1, 0],
    [1.2, 3],
    [Number.MAX_SAFE_INTEGER + 1, 1],
  ])('rejects invalid or unsafe time %j', (numerator, denominator) => {
    expect(() => createExactTime(numerator, denominator)).toThrowError(
      'Invalid exact time',
    );
  });
});
