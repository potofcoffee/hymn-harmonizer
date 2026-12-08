import { ValidationError } from '../core/errors.js';
import {
  DEFAULT_SHAPE_CONSTRAINTS,
  type GuitarShapeConstraints,
} from '../arrangement/guitar-shapes.js';

/** The three documented guitar difficulty levels. */
export type GuitarProfileName = 'simple' | 'standard' | 'advanced';

/** Hard playability limits and bounded search budgets for one guitar profile. */
export interface GuitarProfile {
  readonly name: GuitarProfileName;
  readonly constraints: GuitarShapeConstraints;
  readonly maxCapo: number;
  readonly maxAbsoluteFret: number;
  readonly beamWidth: number;
  readonly shapesPerChord: number;
  readonly maxCandidates: number;
}

function constraints(maxFret: number, maxSpan: number): GuitarShapeConstraints {
  return Object.freeze({
    ...DEFAULT_SHAPE_CONSTRAINTS,
    maxFret,
    maxSpan,
  });
}

/** Immutable built-in profiles; overrides are explicit result metadata, not silent edits. */
export const GUITAR_PROFILES: Readonly<
  Record<GuitarProfileName, GuitarProfile>
> = Object.freeze({
  simple: Object.freeze({
    name: 'simple',
    constraints: constraints(7, 3),
    maxCapo: 7,
    maxAbsoluteFret: 19,
    beamWidth: 16,
    shapesPerChord: 6,
    maxCandidates: 5,
  }),
  standard: Object.freeze({
    name: 'standard',
    constraints: constraints(12, 4),
    maxCapo: 12,
    maxAbsoluteFret: 24,
    beamWidth: 16,
    shapesPerChord: 8,
    maxCandidates: 5,
  }),
  advanced: Object.freeze({
    name: 'advanced',
    constraints: constraints(12, 6),
    maxCapo: 12,
    maxAbsoluteFret: 24,
    beamWidth: 24,
    shapesPerChord: 10,
    maxCandidates: 8,
  }),
});

/** Validate an optional profile name; absent means the standard profile. */
export function parseGuitarProfileName(input: unknown): GuitarProfileName {
  if (input === undefined) {
    return 'standard';
  }
  if (input !== 'simple' && input !== 'standard' && input !== 'advanced') {
    throw new ValidationError(
      'Profile must be simple, standard or advanced',
      '$.profile',
    );
  }
  return input;
}

/** Look up a built-in profile by name. */
export function getGuitarProfile(name: GuitarProfileName): GuitarProfile {
  const profile = GUITAR_PROFILES[name];
  if (profile === undefined) {
    throw new ValidationError('Unknown guitar profile', '$.profile');
  }
  return profile;
}
