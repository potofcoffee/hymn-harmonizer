import { describe, expect, it } from 'vitest';
import { validateMelody } from '../../src/core/melody.js';

const pitch = { letter: 'C', accidental: 0, octave: 4 };

describe('melody validation', () => {
  it('preserves ordered notes, rests, and exact timings', () => {
    const melody = validateMelody([
      {
        kind: 'note',
        pitch,
        start: { numerator: 0, denominator: 1 },
        duration: { numerator: 1, denominator: 4 },
      },
      {
        kind: 'rest',
        start: { numerator: 1, denominator: 4 },
        duration: { numerator: 1, denominator: 8 },
      },
      {
        kind: 'note',
        pitch: { letter: 'D', accidental: 0, octave: 4 },
        start: { numerator: 3, denominator: 8 },
        duration: { numerator: 1, denominator: 8 },
      },
    ]);

    expect(melody).toHaveLength(3);
    expect(melody[1]).toMatchObject({
      kind: 'rest',
      start: { numerator: 1, denominator: 4 },
    });
    expect(Object.isFrozen(melody)).toBe(true);
    expect(Object.isFrozen(melody[0])).toBe(true);
  });

  it('rejects empty, unordered, overlapping, and invalid-duration melodies', () => {
    expect(() => validateMelody([])).toThrowError(
      'Melody must include a sounding note',
    );
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: 1, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
        {
          kind: 'note',
          pitch,
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Melody events must be ordered by start time');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 2 },
        },
        {
          kind: 'note',
          pitch,
          start: { numerator: 1, denominator: 4 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Melody events may not overlap');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 0, denominator: 1 },
        },
      ]),
    ).toThrowError('Event duration must be positive');
    expect(() =>
      validateMelody([
        { kind: 'rest', duration: { numerator: 1, denominator: 4 } },
      ]),
    ).toThrowError(
      expect.objectContaining({
        code: 'INVALID_INPUT',
        path: '$.melody[0].start',
      }),
    );
  });

  it('bounds event counts before validating individual events', () => {
    expect(() => validateMelody(new Array(4097).fill(null))).toThrowError(
      'Melody exceeds 4096 events',
    );
  });

  it('rejects malformed schemas, rests with pitches, negative starts, and unsafe ends', () => {
    expect(() => validateMelody(null)).toThrowError('Melody must be an array');
    expect(() =>
      validateMelody([
        {
          kind: 'unknown',
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Event kind must be note or rest');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Missing required field: pitch');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch: { letter: 'H', accidental: 0, octave: 4 },
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Invalid spelled pitch');
    expect(() =>
      validateMelody([
        {
          kind: 'rest',
          pitch,
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Rest events may not include a pitch');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: -1, denominator: 4 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Event start must be nonnegative');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: '0', denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Invalid exact time');
    expect(() =>
      validateMelody([
        {
          kind: 'note',
          pitch,
          start: { numerator: Number.MAX_SAFE_INTEGER, denominator: 1 },
          duration: { numerator: 1, denominator: 1 },
        },
      ]),
    ).toThrowError('Exact time arithmetic exceeds safe integer range');
    expect(() =>
      validateMelody([
        {
          kind: 'rest',
          start: { numerator: 0, denominator: 1 },
          duration: { numerator: 1, denominator: 4 },
        },
      ]),
    ).toThrowError('Melody must include a sounding note');
  });

  it('rejects sparse event arrays instead of skipping missing events', () => {
    const sparse: unknown[] = [];
    sparse.length = 2;
    sparse[1] = {
      kind: 'note',
      pitch,
      start: { numerator: 1, denominator: 1 },
      duration: { numerator: 1, denominator: 4 },
    };

    expect(() => validateMelody(sparse)).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', path: '$.melody[0]' }),
    );
  });
});
