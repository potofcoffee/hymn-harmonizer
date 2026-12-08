import { ValidationError } from '../core/errors.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';

/** The three documented organ layouts. */
export type OrganProfileName = 'congregational' | 'manualiter' | 'festive';

/** Contextual organ ergonomics and voicing rules. */
export type OrganRuleName =
  | 'range'
  | 'melody-fixed'
  | 'hand-span'
  | 'hand-order'
  | 'right-hand-chord-tones'
  | 'left-hand-chord-tones'
  | 'pedal-chord-tone'
  | 'pedal-leap'
  | 'pedal-stepwise'
  | 'pedal-root'
  | 'pedal-cadence'
  | 'melody-clarity'
  | 'right-hand-enrichment'
  | 'left-hand-completeness'
  | 'span-comfort';

/** Hard rules reject a layout; soft rules are scored; disabled rules are ignored. */
export type OrganRuleSeverity = 'hard' | 'soft' | 'disabled';

/** Inclusive sounding range for one manual or the pedal. */
export interface OrganRange {
  readonly low: SpelledPitch;
  readonly high: SpelledPitch;
}

/** Immutable organ profile with ergonomic limits and bounded search budgets. */
export interface OrganProfile {
  readonly name: OrganProfileName;
  readonly hasPedal: boolean;
  readonly rightHandRange: OrganRange;
  readonly leftHandRange: OrganRange;
  readonly pedalRange: OrganRange;
  readonly maxRightHandSpan: number;
  readonly maxLeftHandSpan: number;
  readonly maxPedalLeap: number;
  readonly rightHandChordTones: number;
  readonly leftHandChordTones: number;
  readonly pedalUsesAllChordTones: boolean;
  readonly rules: Readonly<Record<OrganRuleName, OrganRuleSeverity>>;
  readonly maxPitchCandidatesPerHand: number;
  readonly maxCombinationsPerSlice: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
  readonly maxSlices: number;
}

/** Centralized weights for soft organ preferences. */
export const ORGAN_WEIGHTS = Object.freeze({
  pedalStep: 2,
  pedalLeapPenalty: -2,
  pedalRoot: 2,
  pedalCadence: 3,
  melodyClarity: -3,
  rightHandEnrichment: 2,
  completeness: 2,
  incompleteness: -1,
  spanComfort: -1,
  spanComfortThreshold: 8,
  pedalStepThreshold: 2,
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
): OrganRange {
  return Object.freeze({
    low: pitch(lowLetter, lowAccidental, lowOctave),
    high: pitch(highLetter, highAccidental, highOctave),
  });
}

const BASE_RULES: Readonly<Record<OrganRuleName, OrganRuleSeverity>> =
  Object.freeze({
    range: 'hard',
    'melody-fixed': 'hard',
    'hand-span': 'hard',
    'hand-order': 'hard',
    'right-hand-chord-tones': 'hard',
    'left-hand-chord-tones': 'hard',
    'pedal-chord-tone': 'hard',
    'pedal-leap': 'hard',
    'pedal-stepwise': 'soft',
    'pedal-root': 'soft',
    'pedal-cadence': 'soft',
    'melody-clarity': 'soft',
    'right-hand-enrichment': 'disabled',
    'left-hand-completeness': 'soft',
    'span-comfort': 'soft',
  });

const MANUALITER_RULES: Readonly<Record<OrganRuleName, OrganRuleSeverity>> =
  Object.freeze({
    ...BASE_RULES,
    'pedal-chord-tone': 'disabled',
    'pedal-leap': 'disabled',
    'pedal-stepwise': 'disabled',
    'pedal-root': 'disabled',
    'pedal-cadence': 'disabled',
  });

const FESTIVE_RULES: Readonly<Record<OrganRuleName, OrganRuleSeverity>> =
  Object.freeze({
    ...BASE_RULES,
    'pedal-leap': 'soft',
    'span-comfort': 'disabled',
    'right-hand-enrichment': 'soft',
  });

/** Immutable built-in organ profiles; differences are explicit hard limits and budgets. */
export const ORGAN_PROFILES: Readonly<Record<OrganProfileName, OrganProfile>> =
  Object.freeze({
    congregational: Object.freeze({
      name: 'congregational',
      hasPedal: true,
      rightHandRange: range('C', 0, 4, 'G', 0, 5),
      leftHandRange: range('C', 0, 3, 'C', 0, 5),
      pedalRange: range('C', 0, 2, 'G', 0, 3),
      maxRightHandSpan: 12,
      maxLeftHandSpan: 12,
      maxPedalLeap: 12,
      rightHandChordTones: 0,
      leftHandChordTones: 2,
      pedalUsesAllChordTones: false,
      rules: BASE_RULES,
      maxPitchCandidatesPerHand: 12,
      maxCombinationsPerSlice: 2048,
      beamWidth: 16,
      maxCandidates: 5,
      maxSlices: 64,
    }),
    manualiter: Object.freeze({
      name: 'manualiter',
      hasPedal: false,
      rightHandRange: range('C', 0, 4, 'G', 0, 5),
      leftHandRange: range('G', 0, 2, 'C', 0, 5),
      pedalRange: range('C', 0, 2, 'G', 0, 3),
      maxRightHandSpan: 12,
      maxLeftHandSpan: 10,
      maxPedalLeap: 12,
      rightHandChordTones: 1,
      leftHandChordTones: 2,
      pedalUsesAllChordTones: false,
      rules: MANUALITER_RULES,
      maxPitchCandidatesPerHand: 12,
      maxCombinationsPerSlice: 2048,
      beamWidth: 16,
      maxCandidates: 5,
      maxSlices: 64,
    }),
    festive: Object.freeze({
      name: 'festive',
      hasPedal: true,
      rightHandRange: range('C', 0, 4, 'A', 0, 5),
      leftHandRange: range('F', 0, 2, 'E', 0, 5),
      pedalRange: range('C', 0, 2, 'C', 0, 4),
      maxRightHandSpan: 14,
      maxLeftHandSpan: 14,
      maxPedalLeap: 12,
      rightHandChordTones: 2,
      leftHandChordTones: 3,
      pedalUsesAllChordTones: true,
      rules: FESTIVE_RULES,
      maxPitchCandidatesPerHand: 14,
      maxCombinationsPerSlice: 4096,
      beamWidth: 24,
      maxCandidates: 8,
      maxSlices: 64,
    }),
  });

/** Validate an optional profile name; absent means congregational. */
export function parseOrganProfileName(input: unknown): OrganProfileName {
  if (input === undefined) {
    return 'congregational';
  }
  if (
    input !== 'congregational' &&
    input !== 'manualiter' &&
    input !== 'festive'
  ) {
    throw new ValidationError(
      'Profile must be congregational, manualiter or festive',
      '$.profile',
    );
  }
  return input;
}

/** Look up a built-in organ profile. */
export function getOrganProfile(name: OrganProfileName): OrganProfile {
  const profile = ORGAN_PROFILES[name];
  if (profile === undefined) {
    throw new ValidationError('Unknown organ profile', '$.profile');
  }
  return profile;
}
