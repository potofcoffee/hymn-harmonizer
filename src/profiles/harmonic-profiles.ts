import { ValidationError } from '../core/errors.js';

/** Immutable harmonic grammar policies used by styled progression search. */
export type HarmonicProfileName =
  'diatonic' | 'modal' | 'romantic' | 'pop-worship' | 'baroque';

/** Vocabularies and weighted grammar preferences for one style. */
export interface HarmonicProfile {
  readonly name: HarmonicProfileName;
  readonly useSevenths: boolean;
  readonly useSecondaryDominants: boolean;
  readonly raiseMinorLeadingTone: boolean;
  readonly modalFinalisBonus: number;
  readonly loopBonus: number;
  readonly cadenceBonus: number;
  readonly description: string;
}

/** Shared numeric ranges for the weighted grammar preferences. */
export const HARMONIC_WEIGHTS = Object.freeze({
  maxStyleBonus: 8,
  loopPattern: Object.freeze([0, 4, 5, 3]) as readonly number[],
});

/** Built-in style policies; all values are explicit and inspectable. */
export const HARMONIC_PROFILES: Readonly<
  Record<HarmonicProfileName, HarmonicProfile>
> = Object.freeze({
  diatonic: Object.freeze({
    name: 'diatonic',
    useSevenths: false,
    useSecondaryDominants: false,
    raiseMinorLeadingTone: true,
    modalFinalisBonus: 0,
    loopBonus: 0,
    cadenceBonus: 0,
    description:
      'M2-compatible diatonic triads with a raised minor leading tone',
  }),
  modal: Object.freeze({
    name: 'modal',
    useSevenths: false,
    useSecondaryDominants: false,
    raiseMinorLeadingTone: false,
    modalFinalisBonus: 2,
    loopBonus: 0,
    cadenceBonus: 0,
    description:
      'Diatonic triads of the chosen mode with a modal finalis bonus',
  }),
  romantic: Object.freeze({
    name: 'romantic',
    useSevenths: true,
    useSecondaryDominants: true,
    raiseMinorLeadingTone: true,
    modalFinalisBonus: 0,
    loopBonus: 0,
    cadenceBonus: 1,
    description: 'Diatonic sevenths, secondary dominants and cadence emphasis',
  }),
  'pop-worship': Object.freeze({
    name: 'pop-worship',
    useSevenths: false,
    useSecondaryDominants: false,
    raiseMinorLeadingTone: false,
    modalFinalisBonus: 0,
    loopBonus: 2,
    cadenceBonus: 0,
    description: 'Triads with a I-V-vi-IV loop preference and fewer changes',
  }),
  baroque: Object.freeze({
    name: 'baroque',
    useSevenths: false,
    useSecondaryDominants: false,
    raiseMinorLeadingTone: true,
    modalFinalisBonus: 1,
    loopBonus: 0,
    cadenceBonus: 2,
    description:
      'Modal-finalis awareness with strong dominant-to-tonic cadences',
  }),
});

/** Validate an optional harmonic profile name; absent means diatonic. */
export function parseHarmonicProfileName(input: unknown): HarmonicProfileName {
  if (input === undefined) {
    return 'diatonic';
  }
  if (
    input !== 'diatonic' &&
    input !== 'modal' &&
    input !== 'romantic' &&
    input !== 'pop-worship' &&
    input !== 'baroque'
  ) {
    throw new ValidationError(
      'Harmonic profile must be diatonic, modal, romantic, pop-worship or baroque',
      '$.profile',
    );
  }
  return input;
}

/** Look up a built-in harmonic profile. */
export function getHarmonicProfile(name: HarmonicProfileName): HarmonicProfile {
  const profile = HARMONIC_PROFILES[name];
  if (profile === undefined) {
    throw new ValidationError('Unknown harmonic profile', '$.profile');
  }
  return profile;
}
