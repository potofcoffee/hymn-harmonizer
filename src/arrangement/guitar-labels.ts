import { ValidationError } from '../core/errors.js';
import { createSpelledPitch, pitchToString } from '../core/pitch.js';
import type { Accidental, PitchLetter, SpelledPitch } from '../core/pitch.js';
import type { ChordQuality } from '../harmony/chord.js';

/** Output spelling policy; neither policy changes sounding pitch. */
export type ChordLabelNotation = 'international' | 'german';

/** A letter/accidental pair without octave, used for canonical pitch-class spelling. */
export interface PitchClassSpelling {
  readonly letter: PitchLetter;
  readonly accidental: Accidental;
}

/** Shared suffix table for chord qualities in both notation policies. */
export const QUALITY_SUFFIX: Readonly<Record<ChordQuality, string>> =
  Object.freeze({
    major: '',
    minor: 'm',
    diminished: 'dim',
    augmented: 'aug',
    sus2: 'sus2',
    sus4: 'sus4',
    'major-seventh': 'maj7',
    'dominant-seventh': '7',
    'minor-seventh': 'm7',
    'diminished-seventh': 'dim7',
    'half-diminished-seventh': 'm7b5',
  });

const INTERNATIONAL_SPELLINGS: readonly PitchClassSpelling[] = Object.freeze([
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'D', accidental: 1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'G', accidental: 1 },
  { letter: 'A', accidental: 0 },
  { letter: 'A', accidental: 1 },
  { letter: 'B', accidental: 0 },
]);

const GERMAN_SPELLINGS: readonly PitchClassSpelling[] = Object.freeze([
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'E', accidental: -1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'A', accidental: -1 },
  { letter: 'A', accidental: 0 },
  { letter: 'B', accidental: -1 },
  { letter: 'B', accidental: 0 },
]);

/** Validate an optional notation policy; absent means international. */
export function parseChordLabelNotation(input: unknown): ChordLabelNotation {
  if (input === undefined) {
    return 'international';
  }
  if (input !== 'international' && input !== 'german') {
    throw new ValidationError(
      'Notation must be international or german',
      '$.notation',
    );
  }
  return input;
}

/** Spell one written pitch under the selected policy, preserving its accidental. */
export function formatPitchForNotation(
  pitch: SpelledPitch,
  notation: ChordLabelNotation,
): string {
  if (notation === 'international') {
    return pitchToString(pitch).replace(/-?\d+$/, '');
  }
  const { letter, accidental } = pitch;
  if (accidental > 0) {
    const base = letter === 'B' ? 'H' : letter;
    return `${base}${'is'.repeat(accidental)}`;
  }
  if (accidental < 0) {
    const count = -accidental;
    if (letter === 'B') {
      return `B${'es'.repeat(count - 1)}`;
    }
    if (letter === 'A') {
      return `As${'es'.repeat(count - 1)}`;
    }
    if (letter === 'E') {
      return `Es${'es'.repeat(count - 1)}`;
    }
    return `${letter}${'es'.repeat(count)}`;
  }
  return letter === 'B' ? 'H' : letter;
}

/** Canonical spelling of a pitch class under the selected policy. */
export function canonicalPitchClassSpelling(
  pitchClassValue: number,
  notation: ChordLabelNotation,
): PitchClassSpelling {
  if (
    !Number.isSafeInteger(pitchClassValue) ||
    pitchClassValue < 0 ||
    pitchClassValue > 11
  ) {
    throw new ValidationError(
      'Pitch class must be 0 through 11',
      '$.pitchClass',
    );
  }
  const spellings =
    notation === 'international' ? INTERNATIONAL_SPELLINGS : GERMAN_SPELLINGS;
  const spelling = spellings[pitchClassValue];
  if (spelling === undefined) {
    throw new ValidationError('Invalid pitch class spelling', '$.pitchClass');
  }
  return spelling;
}

/** Spell a canonical pitch class under the selected policy. */
export function formatPitchClassForNotation(
  pitchClassValue: number,
  notation: ChordLabelNotation,
): string {
  const spelling = canonicalPitchClassSpelling(pitchClassValue, notation);
  return formatPitchForNotation(
    createSpelledPitch({ ...spelling, octave: 4 }),
    notation,
  );
}

/** Label a spelled chord root under the selected policy. */
export function formatChordLabel(
  root: SpelledPitch,
  quality: ChordQuality,
  notation: ChordLabelNotation,
): string {
  return `${formatPitchForNotation(root, notation)}${QUALITY_SUFFIX[quality]}`;
}

/** Label a chord root known only by pitch class (used for capo-relative shapes). */
export function formatPitchClassChordLabel(
  rootPitchClass: number,
  quality: ChordQuality,
  notation: ChordLabelNotation,
): string {
  return `${formatPitchClassForNotation(rootPitchClass, notation)}${QUALITY_SUFFIX[quality]}`;
}
