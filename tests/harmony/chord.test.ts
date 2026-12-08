import { describe, expect, it } from 'vitest';
import { validateChordSequence } from '../../src/harmony/chord.js';

const chord = (start: number, duration: number, quality = 'major') => ({
  root: { letter: 'C', accidental: 0, octave: 4 },
  quality,
  start: { numerator: start, denominator: 1 },
  duration: { numerator: duration, denominator: 1 },
});

describe('supplied chord validation', () => {
  it('preserves ordered chord symbols and exact segment timing', () => {
    const chords = validateChordSequence([
      chord(0, 1),
      {
        ...chord(1, 2, 'minor'),
        root: { letter: 'A', accidental: 0, octave: 3 },
      },
    ]);

    expect(chords).toHaveLength(2);
    expect(chords[1]).toMatchObject({
      quality: 'minor',
      start: { numerator: 1, denominator: 1 },
    });
    expect(Object.isFrozen(chords)).toBe(true);
  });

  it('rejects unsupported qualities, overlap, unordered segments, and excess input', () => {
    expect(() => validateChordSequence([chord(0, 1, 'power')])).toThrowError(
      'Unsupported chord quality',
    );
    expect(() =>
      validateChordSequence([chord(0, 2), chord(1, 1)]),
    ).toThrowError('Chord events may not overlap');
    expect(() =>
      validateChordSequence([chord(1, 1), chord(0, 1)]),
    ).toThrowError('Chord events must be ordered by start time');
    expect(() =>
      validateChordSequence(new Array(4097).fill(null)),
    ).toThrowError('Chord sequence exceeds 4096 events');
  });

  it('rejects malformed, empty, negative, zero-duration, and invalid-root chord input', () => {
    expect(() => validateChordSequence(null)).toThrowError(
      'Chord sequence must be an array',
    );
    expect(() => validateChordSequence([])).toThrowError(
      'Chord sequence must not be empty',
    );
    expect(() =>
      validateChordSequence([
        { ...chord(0, 1), root: { letter: 'H', accidental: 0, octave: 3 } },
      ]),
    ).toThrowError('Invalid spelled pitch');
    expect(() => validateChordSequence([chord(-1, 1)])).toThrowError(
      'Chord start must be nonnegative',
    );
    expect(() => validateChordSequence([chord(0, 0)])).toThrowError(
      'Chord duration must be positive',
    );
    expect(() =>
      validateChordSequence([
        { ...chord(0, 1), duration: { numerator: 1, denominator: 0 } },
      ]),
    ).toThrowError('Invalid exact time');
  });

  it('rejects sparse chord arrays instead of skipping missing entries', () => {
    const sparse: unknown[] = [];
    sparse.length = 2;
    sparse[1] = chord(1, 1);

    expect(() => validateChordSequence(sparse)).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT', path: '$.chords[0]' }),
    );
  });
});
