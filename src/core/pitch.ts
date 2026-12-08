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

/** Natural semitone offsets by letter, shared by key spelling and chord spelling. */
export const NATURAL_SEMITONES: Readonly<Record<PitchLetter, number>> = {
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
  return pitchClass(left) === pitchClass(right);
}

/** Return the 12-TET pitch class in the range 0–11. */
export function pitchClass(pitch: SpelledPitch): number {
  const value = NATURAL_SEMITONES[pitch.letter] + pitch.accidental;
  return ((value % 12) + 12) % 12;
}

/** Return a BigInt semitone coordinate for exact interval-size comparisons. */
export function pitchHeight(pitch: SpelledPitch): bigint {
  return (
    BigInt(pitch.octave) * 12n +
    BigInt(NATURAL_SEMITONES[pitch.letter] + pitch.accidental)
  );
}
