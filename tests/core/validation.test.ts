import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/core/errors.js';
import { validateRecord } from '../../src/core/validation.js';

describe('input validation', () => {
  it('returns a readonly record for valid object input', () => {
    const value = validateRecord({ letter: 'C' }, ['letter']);
    expect(value).toEqual({ letter: 'C' });
  });

  it('reports structured errors for non-record and missing fields', () => {
    expect(() => validateRecord(null, ['letter'])).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', path: '$' }),
    );
    try {
      validateRecord({}, ['letter']);
      throw new Error('Expected validation to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect(error).toMatchObject({ code: 'INVALID_INPUT', path: '$.letter' });
    }
  });
});
