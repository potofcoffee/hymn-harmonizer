import { describe, expect, it } from 'vitest';
import {
  createSpelledPitch,
  pitchToString,
  samePitchClass,
} from '../../src/core/pitch.js';

describe('spelled pitch', () => {
  it('preserves enharmonic spelling while comparing pitch class separately', () => {
    const cSharp = createSpelledPitch({
      letter: 'C',
      accidental: 1,
      octave: 4,
    });
    const dFlat = createSpelledPitch({
      letter: 'D',
      accidental: -1,
      octave: 4,
    });

    expect(pitchToString(cSharp)).toBe('C#4');
    expect(pitchToString(dFlat)).toBe('Db4');
    expect(cSharp).not.toEqual(dFlat);
    expect(samePitchClass(cSharp, dFlat)).toBe(true);
  });

  it('supports double accidentals and signed octaves', () => {
    expect(
      pitchToString(
        createSpelledPitch({ letter: 'F', accidental: 2, octave: -1 }),
      ),
    ).toBe('F##-1');
    expect(
      pitchToString(
        createSpelledPitch({ letter: 'B', accidental: -2, octave: 8 }),
      ),
    ).toBe('Bbb8');
  });

  it.each([
    { letter: 'H', accidental: 0, octave: 4 },
    { letter: 'A', accidental: 3, octave: 4 },
    { letter: 'A', accidental: 0, octave: 1.5 },
  ])('rejects invalid pitch input %#', (input) => {
    expect(() => createSpelledPitch(input)).toThrowError(
      'Invalid spelled pitch',
    );
  });
});
