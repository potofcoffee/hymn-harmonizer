import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { realizeGuitarSymbols } from '../../src/arrangement/guitar-symbols.js';
import { validateRecord } from '../../src/core/validation.js';

describe('M1 original fixture', () => {
  it('realizes the fixed chord sequence while preserving the notated melody', () => {
    const raw: unknown = JSON.parse(
      readFileSync(
        new URL('../fixtures/m1-original-fragment.json', import.meta.url),
        'utf8',
      ),
    );
    const fixture = validateRecord(raw, ['input', 'expected']);
    const expected = validateRecord(fixture.expected, [
      'symbols',
      'classifications',
      'fitScore',
      'diagnostics',
    ]);
    const result = realizeGuitarSymbols(fixture.input);

    expect(result.guitarSymbols.map(({ symbol }) => symbol)).toEqual(
      expected.symbols,
    );
    expect(
      result.classifications.map(({ classification }) => classification),
    ).toEqual(expected.classifications);
    expect(result.score.fitScore).toBe(expected.fitScore);
    expect(result.diagnostics).toEqual(expected.diagnostics);
    expect(result.melody.map((event) => event.start)).toEqual([
      { numerator: 0, denominator: 1 },
      { numerator: 1, denominator: 1 },
      { numerator: 2, denominator: 1 },
      { numerator: 3, denominator: 1 },
      { numerator: 4, denominator: 1 },
    ]);
  });
});
