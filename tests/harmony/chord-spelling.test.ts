import { describe, expect, it } from 'vitest';
import { createSpelledPitch, pitchClass } from '../../src/core/pitch.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import type { ChordQuality } from '../../src/harmony/chord.js';
import {
  CHORD_TONE_DIATONIC_STEPS,
  chordTonePitchClasses,
  spellChordTone,
} from '../../src/harmony/chord-spelling.js';

const root = (letter: string, accidental: number, octave: number) =>
  createSpelledPitch({ letter, accidental, octave });

const QUALITIES: readonly ChordQuality[] = [
  'major',
  'minor',
  'diminished',
  'augmented',
  'sus2',
  'sus4',
  'major-seventh',
  'dominant-seventh',
  'minor-seventh',
  'diminished-seventh',
  'half-diminished-seventh',
];

describe('chord-tone spelling', () => {
  it('spells diatonic chord tones with correct letters and accidentals', () => {
    const c = root('C', 0, 4);
    expect(spellChordTone(c, 0)).toEqual({
      letter: 'C',
      accidental: 0,
      octave: 4,
    });
    expect(spellChordTone(c, 4)).toEqual({
      letter: 'E',
      accidental: 0,
      octave: 4,
    });
    expect(spellChordTone(c, 7)).toEqual({
      letter: 'G',
      accidental: 0,
      octave: 4,
    });
    expect(spellChordTone(c, 10)).toEqual({
      letter: 'B',
      accidental: -1,
      octave: 4,
    });

    expect(spellChordTone(root('F', 1, 3), 4)).toEqual({
      letter: 'A',
      accidental: 1,
      octave: 3,
    });
    expect(spellChordTone(root('B', -1, 3), 4)).toEqual({
      letter: 'D',
      accidental: 0,
      octave: 4,
    });
    expect(spellChordTone(root('A', 0, 3), 3)).toEqual({
      letter: 'C',
      accidental: 0,
      octave: 4,
    });
    expect(spellChordTone(root('C', 0, 4), 6)).toEqual({
      letter: 'G',
      accidental: -1,
      octave: 4,
    });
    expect(spellChordTone(root('C', 0, 4), 8)).toEqual({
      letter: 'G',
      accidental: 1,
      octave: 4,
    });
  });

  it('preserves sounding pitch classes for every root and chord interval', () => {
    for (const letter of ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const) {
      for (const accidental of [-1, 0, 1] as const) {
        const chordRoot = root(letter, accidental, 4);
        for (const quality of QUALITIES) {
          for (const interval of CHORD_INTERVALS[quality]) {
            if (letter === 'B' && accidental === 1 && interval === 8) {
              expect(() => spellChordTone(chordRoot, interval)).toThrowError(
                'beyond the supported range',
              );
              continue;
            }
            const spelled = spellChordTone(chordRoot, interval);
            expect(
              pitchClass(spelled),
              `${letter}${accidental} + ${interval}`,
            ).toBe((pitchClass(chordRoot) + interval) % 12);
          }
        }
      }
    }
  });

  it('wraps letters and octaves consistently', () => {
    expect(spellChordTone(root('B', 0, 4), 4)).toEqual({
      letter: 'D',
      accidental: 1,
      octave: 5,
    });
    expect(spellChordTone(root('B', -1, 4), 7)).toEqual({
      letter: 'F',
      accidental: 0,
      octave: 5,
    });
  });

  it('exposes chord tone pitch classes for all supported qualities', () => {
    expect(CHORD_TONE_DIATONIC_STEPS[7]).toBe(4);
    for (const quality of QUALITIES) {
      expect(chordTonePitchClasses(root('C', 0, 4), quality)).toEqual(
        CHORD_INTERVALS[quality],
      );
    }
    expect(chordTonePitchClasses(root('B', -1, 3), 'major')).toEqual([
      10, 2, 5,
    ]);
  });

  it('rejects unsupported intervals', () => {
    for (const interval of [1, 12, -1, 1.5, Number.NaN]) {
      expect(() => spellChordTone(root('C', 0, 4), interval)).toThrowError(
        /interval/,
      );
    }
  });
});
