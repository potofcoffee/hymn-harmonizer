import { ValidationError } from './errors.js';
import { validateRecord } from './validation.js';

/** A diatonic letter with a chromatic accidental and written octave. */
export type PitchLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

/** Semitone alteration from the natural letter, limited to double accidentals. */
export type Accidental = -2 | -1 | 0 | 1 | 2;

/** A written pitch; enharmonic spellings remain distinct values. */
export interface SpelledPitch {
  readonly letter: PitchLetter;
  readonly accidental: Accidental;
  readonly octave: number;
}

const NATURAL_SEMITONES: Readonly<Record<PitchLetter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function isPitchLetter(value: unknown): value is PitchLetter {
  return (
    value === 'A' ||
    value === 'B' ||
    value === 'C' ||
    value === 'D' ||
    value === 'E' ||
    value === 'F' ||
    value === 'G'
  );
}

function isAccidental(value: unknown): value is Accidental {
  return (
    value === -2 || value === -1 || value === 0 || value === 1 || value === 2
  );
}

/** Construct a validated pitch without changing its notated spelling. */
export function createSpelledPitch(input: unknown): SpelledPitch {
  const value = validateRecord(input, ['letter', 'accidental', 'octave']);
  if (
    !isPitchLetter(value.letter) ||
    !isAccidental(value.accidental) ||
    typeof value.octave !== 'number' ||
    !Number.isSafeInteger(value.octave)
  ) {
    throw new ValidationError('Invalid spelled pitch', '$');
  }

  return Object.freeze({
    letter: value.letter,
    accidental: value.accidental,
    octave: value.octave,
  });
}

/** Format a written pitch with ASCII accidental symbols. */
export function pitchToString(pitch: SpelledPitch): string {
  const accidental =
    pitch.accidental < 0
      ? 'b'.repeat(-pitch.accidental)
      : '#'.repeat(pitch.accidental);
  return `${pitch.letter}${accidental}${pitch.octave}`;
}

/** Compare chromatic pitch class while leaving the original spelling intact. */
export function samePitchClass(
  left: SpelledPitch,
  right: SpelledPitch,
): boolean {
  const leftClass = (NATURAL_SEMITONES[left.letter] + left.accidental) % 12;
  const rightClass = (NATURAL_SEMITONES[right.letter] + right.accidental) % 12;
  return (leftClass + 12) % 12 === (rightClass + 12) % 12;
}
