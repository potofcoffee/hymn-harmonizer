import { ValidationError } from '../core/errors.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';

/** The four fixed-role voices of a SATB texture. */
export type SatbVoice = 'soprano' | 'alto' | 'tenor' | 'bass';

/** Contextual voice-leading rules; each profile classifies each rule. */
export type SatbRuleName =
  | 'range'
  | 'crossing'
  | 'overlap'
  | 'spacing'
  | 'parallel-perfect'
  | 'direct-perfect'
  | 'doubled-leading-tone'
  | 'chord-completeness'
  | 'large-leap'
  | 'leading-tone-resolution';

/** Hard rules reject a voicing; soft rules are scored and reported; disabled rules are ignored. */
export type SatbRuleSeverity = 'hard' | 'soft' | 'disabled';

/** Three immutable historical-style policies, not claims of stylistic authenticity. */
export type SatbProfileName = 'simple' | 'traditional' | 'strict' | 'baroque';

/** Inclusive sounding range for one voice. */
export interface SatbRange {
  readonly low: SpelledPitch;
  readonly high: SpelledPitch;
}

/** Immutable hard rules, ranges and bounded search budgets for one style. */
export interface SatbProfile {
  readonly name: SatbProfileName;
  readonly ranges: Readonly<Record<SatbVoice, SatbRange>>;
  readonly rules: Readonly<Record<SatbRuleName, SatbRuleSeverity>>;
  readonly maxSemitonesBetweenUpperVoices: number;
  readonly maxPitchCandidatesPerVoice: number;
  readonly maxCombinationsPerSlice: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
  readonly maxSlices: number;
}

/** Centralized numeric weights for soft SATB preferences. */
export const SATB_WEIGHTS = Object.freeze({
  crossing: -6,
  parallelPerfect: -6,
  sopranoChordTone: 2,
  sopranoNonChordTone: -2,
  doubledRoot: 2,
  rootNotDoubled: -1,
  incompleteChord: -3,
  doubledLeadingTone: -4,
  doubledThird: -1,
  spacingExceeded: -2,
  largeLeap: -1,
  excessiveLeap: -3,
  tritoneLeap: -2,
  overlap: -2,
  directPerfect: -3,
  missingLeadingToneResolution: -2,
  cadenceBassTonic: 3,
  cadenceSopranoTonic: 2,
  cadenceDominantToTonicBass: 2,
  rootPositionBass: 1,
});

function pitch(
  letter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B',
  accidental: -1 | 0 | 1,
  octave: number,
): SpelledPitch {
  return createSpelledPitch({ letter, accidental, octave });
}

function range(
  lowLetter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B',
  lowAccidental: -1 | 0 | 1,
  lowOctave: number,
  highLetter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B',
  highAccidental: -1 | 0 | 1,
  highOctave: number,
): SatbRange {
  return Object.freeze({
    low: pitch(lowLetter, lowAccidental, lowOctave),
    high: pitch(highLetter, highAccidental, highOctave),
  });
}

const SIMPLE_RULES: Readonly<Record<SatbRuleName, SatbRuleSeverity>> =
  Object.freeze({
    range: 'hard',
    crossing: 'hard',
    overlap: 'soft',
    spacing: 'disabled',
    'parallel-perfect': 'soft',
    'direct-perfect': 'disabled',
    'doubled-leading-tone': 'soft',
    'chord-completeness': 'soft',
    'large-leap': 'soft',
    'leading-tone-resolution': 'disabled',
  });

const TRADITIONAL_RULES: Readonly<Record<SatbRuleName, SatbRuleSeverity>> =
  Object.freeze({
    range: 'hard',
    crossing: 'hard',
    overlap: 'soft',
    spacing: 'soft',
    'parallel-perfect': 'hard',
    'direct-perfect': 'soft',
    'doubled-leading-tone': 'hard',
    'chord-completeness': 'soft',
    'large-leap': 'soft',
    'leading-tone-resolution': 'soft',
  });

const STRICT_RULES: Readonly<Record<SatbRuleName, SatbRuleSeverity>> =
  Object.freeze({
    range: 'hard',
    crossing: 'hard',
    overlap: 'hard',
    spacing: 'hard',
    'parallel-perfect': 'hard',
    'direct-perfect': 'hard',
    'doubled-leading-tone': 'hard',
    'chord-completeness': 'hard',
    'large-leap': 'soft',
    'leading-tone-resolution': 'soft',
  });

const BAROQUE_RULES: Readonly<Record<SatbRuleName, SatbRuleSeverity>> =
  Object.freeze({
    ...STRICT_RULES,
    'leading-tone-resolution': 'hard',
  });

/** Immutable built-in style profiles. */
export const SATB_PROFILES: Readonly<Record<SatbProfileName, SatbProfile>> =
  Object.freeze({
    simple: Object.freeze({
      name: 'simple',
      ranges: Object.freeze({
        soprano: range('C', 0, 4, 'E', 0, 5),
        alto: range('A', 0, 3, 'C', 0, 5),
        tenor: range('F', 0, 3, 'E', 0, 4),
        bass: range('G', 0, 2, 'G', 0, 3),
      }),
      rules: SIMPLE_RULES,
      maxSemitonesBetweenUpperVoices: 14,
      maxPitchCandidatesPerVoice: 12,
      maxCombinationsPerSlice: 2048,
      beamWidth: 12,
      maxCandidates: 3,
      maxSlices: 64,
    }),
    traditional: Object.freeze({
      name: 'traditional',
      ranges: Object.freeze({
        soprano: range('C', 0, 4, 'G', 0, 5),
        alto: range('G', 0, 3, 'D', 0, 5),
        tenor: range('C', 0, 3, 'G', 0, 4),
        bass: range('E', 0, 2, 'C', 0, 4),
      }),
      rules: TRADITIONAL_RULES,
      maxSemitonesBetweenUpperVoices: 12,
      maxPitchCandidatesPerVoice: 16,
      maxCombinationsPerSlice: 4096,
      beamWidth: 16,
      maxCandidates: 5,
      maxSlices: 64,
    }),
    strict: Object.freeze({
      name: 'strict',
      ranges: Object.freeze({
        soprano: range('D', 0, 4, 'F', 0, 5),
        alto: range('A', 0, 3, 'C', 0, 5),
        tenor: range('D', 0, 3, 'F', 0, 4),
        bass: range('F', 0, 2, 'A', 1, 3),
      }),
      rules: STRICT_RULES,
      maxSemitonesBetweenUpperVoices: 12,
      maxPitchCandidatesPerVoice: 16,
      maxCombinationsPerSlice: 6144,
      beamWidth: 24,
      maxCandidates: 8,
      maxSlices: 64,
    }),
    baroque: Object.freeze({
      name: 'baroque',
      ranges: Object.freeze({
        soprano: range('C', 0, 4, 'G', 0, 5),
        alto: range('G', 0, 3, 'D', 0, 5),
        tenor: range('C', 0, 3, 'G', 0, 4),
        bass: range('E', 0, 2, 'C', 0, 4),
      }),
      rules: BAROQUE_RULES,
      maxSemitonesBetweenUpperVoices: 12,
      maxPitchCandidatesPerVoice: 16,
      maxCombinationsPerSlice: 6144,
      beamWidth: 24,
      maxCandidates: 8,
      maxSlices: 64,
    }),
  });

/** Validate an optional profile name; absent means traditional. */
export function parseSatbProfileName(input: unknown): SatbProfileName {
  if (input === undefined) {
    return 'traditional';
  }
  if (
    input !== 'simple' &&
    input !== 'traditional' &&
    input !== 'strict' &&
    input !== 'baroque'
  ) {
    throw new ValidationError(
      'Profile must be simple, traditional, strict or baroque',
      '$.profile',
    );
  }
  return input;
}

/** Look up a built-in SATB profile. */
export function getSatbProfile(name: SatbProfileName): SatbProfile {
  const profile = SATB_PROFILES[name];
  if (profile === undefined) {
    throw new ValidationError('Unknown SATB profile', '$.profile');
  }
  return profile;
}
