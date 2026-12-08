import { ValidationError } from '../core/errors.js';
import {
  NATURAL_SEMITONES,
  createSpelledPitch,
  pitchClass,
} from '../core/pitch.js';
import type { Accidental, PitchLetter, SpelledPitch } from '../core/pitch.js';
import { CHORD_INTERVALS } from './chord.js';
import type { ChordQuality } from './chord.js';

/** Diatonic letter steps for each supported chord-tone semitone interval. */
export const CHORD_TONE_DIATONIC_STEPS: Readonly<Record<number, number>> =
  Object.freeze({
    0: 0,
    2: 1,
    3: 2,
    4: 2,
    5: 3,
    6: 4,
    7: 4,
    8: 4,
    9: 5,
    10: 6,
    11: 6,
  });

const LETTERS: readonly PitchLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const ACCIDENTALS: readonly Accidental[] = [-2, -1, 0, 1, 2];

/**
 * Spell a chord tone with the correct letter and accidental for the root's spelling.
 * Enharmonic alternatives are not substituted: a third above F-sharp is A-sharp.
 */
export function spellChordTone(
  root: SpelledPitch,
  interval: number,
): SpelledPitch {
  if (!Number.isSafeInteger(interval)) {
    throw new ValidationError(
      'Chord interval must be a safe integer',
      '$.interval',
    );
  }
  const steps = CHORD_TONE_DIATONIC_STEPS[interval];
  if (steps === undefined) {
    throw new ValidationError('Unsupported chord-tone interval', '$.interval');
  }
  const rootLetterIndex = LETTERS.indexOf(root.letter);
  if (rootLetterIndex < 0) {
    throw new ValidationError('Invalid chord root letter', '$.root');
  }
  const absoluteLetterIndex = rootLetterIndex + steps;
  const letter = LETTERS[absoluteLetterIndex % LETTERS.length];
  if (letter === undefined) {
    throw new ValidationError('Invalid chord-tone letter', '$.interval');
  }
  const targetPitchClass = (pitchClass(root) + interval) % 12;
  const accidental = ACCIDENTALS.find(
    (candidate) =>
      (NATURAL_SEMITONES[letter] + candidate + 12) % 12 === targetPitchClass,
  );
  if (accidental === undefined) {
    throw new ValidationError(
      'Chord tone requires an accidental beyond the supported range',
      '$.interval',
    );
  }
  return createSpelledPitch({
    letter,
    accidental,
    octave: root.octave + Math.floor(absoluteLetterIndex / LETTERS.length),
  });
}

/** Sounding pitch classes of a chord's tone set. */
export function chordTonePitchClasses(
  root: SpelledPitch,
  quality: ChordQuality,
): readonly number[] {
  return Object.freeze(
    CHORD_INTERVALS[quality].map(
      (interval) => (pitchClass(root) + interval) % 12,
    ),
  );
}
