import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyEvent, MelodyNote } from '../core/melody.js';
import { createSpelledPitch, pitchClass, pitchHeight } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import { compareExactTime } from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';
import { CHORD_INTERVALS, validateChordSequence } from '../harmony/chord.js';
import type { TimedChord } from '../harmony/chord.js';
import { spellChordTone } from '../harmony/chord-spelling.js';
import {
  getOrganProfile,
  parseOrganProfileName,
  type OrganProfile,
  type OrganProfileName,
} from '../profiles/organ-profiles.js';
import {
  evaluateOrganRules,
  type OrganFindingCode,
  type OrganLayout,
  type OrganRuleFinding,
} from './organ-rules.js';

/** One timed organ layout with the fixed melody on top of the right hand. */
export interface OrganEvent {
  readonly chordIndex: number;
  readonly chord: TimedChord;
  readonly start: ExactTime;
  readonly duration: ExactTime;
  readonly melody: SpelledPitch;
  readonly rightHand: readonly SpelledPitch[];
  readonly leftHand: readonly SpelledPitch[];
  readonly pedal: SpelledPitch | null;
}

/** Decomposed soft-score components plus their stable total. */
export interface OrganScore {
  readonly harmonySupport: number;
  readonly ergonomics: number;
  readonly pedalMotion: number;
  readonly melodicClarity: number;
  readonly cadence: number;
  readonly total: number;
}

/** A soft finding retained on a ranked candidate. */
export type OrganViolation = OrganRuleFinding & { readonly severity: 'soft' };

/** A ranked, fully checked organ realization of the supplied harmony. */
export interface OrganCandidate {
  readonly rank: number;
  readonly profile: OrganProfileName;
  readonly events: readonly OrganEvent[];
  readonly score: OrganScore;
  readonly violations: readonly OrganViolation[];
}

/** Stable counters for the bounded organ search. */
export interface OrganSearchStats {
  readonly profile: OrganProfileName;
  readonly slices: number;
  readonly layoutsEvaluated: number;
  readonly hardRejected: number;
  readonly statesExpanded: number;
  readonly statesPruned: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
}

/** Structured explanation of a hard-constraint conflict. */
export interface OrganUnsatisfiableDiagnostic {
  readonly code: 'UNSATISFIABLE_CONSTRAINTS';
  readonly message: string;
  readonly rule: OrganFindingCode | 'no-layout';
  readonly sliceIndex: number;
  readonly chordIndex: number;
  readonly profile: OrganProfileName;
}

/** Optional explicit search bounds; absent values come from the profile. */
export interface OrganOptions {
  readonly maxCandidates?: number;
  readonly beamWidth?: number;
  readonly maxPitchCandidatesPerHand?: number;
  readonly maxCombinationsPerSlice?: number;
}

/** Successful deterministic organ arrangement result. */
export interface OrganSuccess {
  readonly status: 'success';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly OrganCandidate[];
  readonly diagnostics: readonly OrganUnsatisfiableDiagnostic[];
  readonly search: OrganSearchStats;
}

/** Structured result when no layout satisfies the hard ergonomic rules. */
export interface OrganUnsatisfiable {
  readonly status: 'unsatisfiable';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly OrganCandidate[];
  readonly diagnostics: readonly OrganUnsatisfiableDiagnostic[];
  readonly search: OrganSearchStats;
}

/** Result of bounded organ arrangement. */
export type OrganResult = OrganSuccess | OrganUnsatisfiable;

interface OrganKeyHint {
  readonly tonic: SpelledPitch;
  readonly mode: 'major' | 'minor';
}

interface OrganSlice {
  readonly chordIndex: number;
  readonly chord: TimedChord;
  readonly melody: MelodyNote;
}

interface ParsedOrganOptions {
  readonly maxCandidates: number;
  readonly beamWidth: number;
  readonly maxPitchCandidatesPerHand: number;
  readonly maxCombinationsPerSlice: number;
}

interface OrganHands {
  readonly rightHand: readonly SpelledPitch[];
  readonly leftHand: readonly SpelledPitch[];
}

interface OrganState {
  readonly layouts: readonly OrganLayout[];
  readonly findings: readonly OrganRuleFinding[];
  readonly score: number;
  readonly tie: number;
}

interface OrganRejection {
  readonly rule: OrganFindingCode | 'no-layout';
  readonly sliceIndex: number;
  readonly chordIndex: number;
}

const SCORE_GROUPS: Readonly<
  Record<OrganFindingCode, keyof Omit<OrganScore, 'total'>>
> = Object.freeze({
  range: 'ergonomics',
  'melody-fixed': 'melodicClarity',
  'hand-span': 'ergonomics',
  'hand-order': 'ergonomics',
  'right-hand-chord-tones': 'harmonySupport',
  'left-hand-chord-tones': 'harmonySupport',
  'pedal-chord-tone': 'harmonySupport',
  'pedal-leap': 'pedalMotion',
  'pedal-stepwise': 'pedalMotion',
  'pedal-root': 'harmonySupport',
  'pedal-cadence': 'cadence',
  'melody-clarity': 'melodicClarity',
  'right-hand-enrichment': 'harmonySupport',
  'left-hand-completeness': 'harmonySupport',
  'span-comfort': 'ergonomics',
});

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function height(pitch: SpelledPitch): number {
  return Number(pitchHeight(pitch));
}

function parseBoundedInteger(
  input: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
  field: string,
): number {
  if (input === undefined) {
    return fallback;
  }
  if (
    typeof input !== 'number' ||
    !Number.isSafeInteger(input) ||
    input < minimum ||
    input > maximum
  ) {
    throw new ValidationError(
      `${field} must be an integer from ${minimum} through ${maximum}`,
      `$.options.${field}`,
    );
  }
  return input;
}

function parseOptions(
  input: unknown,
  profile: OrganProfile,
): ParsedOrganOptions {
  const value =
    input === undefined ? undefined : validateRecord(input, [], '$.options');
  return Object.freeze({
    maxCandidates: parseBoundedInteger(
      value?.maxCandidates,
      profile.maxCandidates,
      1,
      10,
      'maxCandidates',
    ),
    beamWidth: parseBoundedInteger(
      value?.beamWidth,
      profile.beamWidth,
      1,
      32,
      'beamWidth',
    ),
    maxPitchCandidatesPerHand: parseBoundedInteger(
      value?.maxPitchCandidatesPerHand,
      profile.maxPitchCandidatesPerHand,
      1,
      16,
      'maxPitchCandidatesPerHand',
    ),
    maxCombinationsPerSlice: parseBoundedInteger(
      value?.maxCombinationsPerSlice,
      profile.maxCombinationsPerSlice,
      1,
      8192,
      'maxCombinationsPerSlice',
    ),
  });
}

function parseKeyHint(input: unknown): OrganKeyHint | undefined {
  if (input === undefined) {
    return undefined;
  }
  const value = validateRecord(input, ['tonic', 'mode'], '$.keyHint');
  let tonic: SpelledPitch;
  try {
    tonic = createSpelledPitch(value.tonic);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new ValidationError(error.message, '$.keyHint.tonic');
    }
    throw error;
  }
  if (value.mode !== 'major' && value.mode !== 'minor') {
    throw new ValidationError('Mode must be major or minor', '$.keyHint.mode');
  }
  return Object.freeze({ tonic, mode: value.mode });
}

function parseSlices(
  melody: readonly MelodyEvent[],
  chords: readonly TimedChord[],
  maxSlices: number,
): readonly OrganSlice[] {
  if (chords.length > maxSlices) {
    throw new ValidationError(
      `Organ arrangement is limited to ${maxSlices} chord slices`,
      '$.chords',
    );
  }
  return Object.freeze(
    chords.map((chord, chordIndex) => {
      const soprano = melody.find(
        (event): event is MelodyNote =>
          event.kind === 'note' &&
          compareExactTime(event.start, chord.start) === 0,
      );
      if (soprano === undefined) {
        throw new ValidationError(
          'No melody note sounds at a chord onset',
          `$.chords[${chordIndex}].start`,
        );
      }
      return Object.freeze({ chordIndex, chord, melody: soprano });
    }),
  );
}

function chordPitchCandidates(
  chord: TimedChord,
  low: SpelledPitch,
  high: SpelledPitch,
  limit: number,
): readonly SpelledPitch[] {
  const lowHeight = height(low);
  const highHeight = height(high);
  const byHeight = new Map<number, SpelledPitch>();
  for (const interval of CHORD_INTERVALS[chord.quality]) {
    const base = spellChordTone(chord.root, interval);
    for (let octave = base.octave - 2; octave <= base.octave + 2; octave += 1) {
      const pitch =
        octave === base.octave ? base : createSpelledPitch({ ...base, octave });
      const value = height(pitch);
      if (value >= lowHeight && value <= highHeight) {
        byHeight.set(value, pitch);
      }
    }
  }
  const pitches = [...byHeight.entries()].sort(
    (left, right) => left[0] - right[0],
  );
  if (pitches.length <= limit) {
    return Object.freeze(pitches.map(([, pitch]) => pitch));
  }
  const center = (lowHeight + highHeight) / 2;
  return Object.freeze(
    [...pitches]
      .sort(
        (left, right) =>
          Math.abs(left[0] - center) - Math.abs(right[0] - center) ||
          left[0] - right[0],
      )
      .slice(0, limit)
      .sort((left, right) => left[0] - right[0])
      .map(([, pitch]) => pitch),
  );
}

function combinations(
  pitches: readonly SpelledPitch[],
  maximumCount: number,
): readonly (readonly SpelledPitch[])[] {
  const result: (readonly SpelledPitch[])[] = [Object.freeze([])];
  function extend(start: number, chosen: SpelledPitch[]): void {
    if (chosen.length >= maximumCount) {
      return;
    }
    for (let index = start; index < pitches.length; index += 1) {
      const pitch = pitches[index];
      if (pitch === undefined) {
        continue;
      }
      const next = [...chosen, pitch];
      result.push(Object.freeze(next));
      extend(index + 1, next);
    }
  }
  extend(0, []);
  return Object.freeze(result);
}

function sorted(pitches: readonly SpelledPitch[]): readonly SpelledPitch[] {
  return Object.freeze(
    [...pitches].sort((left, right) => height(left) - height(right)),
  );
}

function handLayouts(
  slice: OrganSlice,
  profile: OrganProfile,
  options: ParsedOrganOptions,
): readonly OrganHands[] {
  const melodyHeight = height(slice.melody.pitch);
  const rightPitches = chordPitchCandidates(
    slice.chord,
    profile.rightHandRange.low,
    profile.rightHandRange.high,
    options.maxPitchCandidatesPerHand,
  ).filter(
    (pitch) =>
      height(pitch) < melodyHeight &&
      melodyHeight - height(pitch) > 2 &&
      melodyHeight - height(pitch) <= profile.maxRightHandSpan,
  );
  const leftPitches = chordPitchCandidates(
    slice.chord,
    profile.leftHandRange.low,
    profile.leftHandRange.high,
    options.maxPitchCandidatesPerHand,
  ).filter((pitch) => height(pitch) < melodyHeight);
  const rightSets = combinations(rightPitches, profile.rightHandChordTones);
  const leftSets = combinations(leftPitches, profile.leftHandChordTones).filter(
    (pitches) => {
      const values = pitches.map(height);
      return (
        values.length === 0 ||
        Math.max(...values) - Math.min(...values) <= profile.maxLeftHandSpan
      );
    },
  );
  const layouts: OrganHands[] = [];
  for (const right of rightSets) {
    const rightHand = sorted([...right, slice.melody.pitch]);
    for (const left of leftSets) {
      const leftHand = sorted(left);
      const lowestRight = Math.min(...rightHand.map(height));
      const highestLeft =
        leftHand.length === 0 ? -Infinity : Math.max(...leftHand.map(height));
      if (lowestRight >= highestLeft) {
        layouts.push(Object.freeze({ rightHand, leftHand }));
      }
    }
  }
  return Object.freeze(layouts);
}

function pedalCandidates(
  slice: OrganSlice,
  profile: OrganProfile,
  options: ParsedOrganOptions,
): readonly (SpelledPitch | null)[] {
  if (!profile.hasPedal) {
    return Object.freeze([null]);
  }
  const pitches = chordPitchCandidates(
    slice.chord,
    profile.pedalRange.low,
    profile.pedalRange.high,
    options.maxPitchCandidatesPerHand,
  );
  const root = pitchClass(slice.chord.root);
  const fifth = (root + 7) % 12;
  const filtered = profile.pedalUsesAllChordTones
    ? pitches
    : pitches.filter((pitch) => {
        const value = pitchClass(pitch);
        return value === root || value === fifth;
      });
  return Object.freeze([...filtered]);
}

function compareStates(left: OrganState, right: OrganState): number {
  if (left.score !== right.score) {
    return right.score - left.score;
  }
  if (left.findings.length !== right.findings.length) {
    return left.findings.length - right.findings.length;
  }
  return left.tie - right.tie;
}

function layoutSignature(layout: OrganLayout): string {
  const names = (pitches: readonly SpelledPitch[]) =>
    pitches
      .map((pitch) => `${pitch.letter}${pitch.accidental}${pitch.octave}`)
      .join(',');
  const pedal = layout.pedal;
  return `${names(layout.rightHand)}/${names(layout.leftHand)}/${
    pedal === null
      ? 'none'
      : `${pedal.letter}${pedal.accidental}${pedal.octave}`
  }`;
}

function scoreFromFindings(
  findings: readonly OrganRuleFinding[],
  total: number,
): OrganScore {
  const score: {
    harmonySupport: number;
    ergonomics: number;
    pedalMotion: number;
    melodicClarity: number;
    cadence: number;
  } = {
    harmonySupport: 0,
    ergonomics: 0,
    pedalMotion: 0,
    melodicClarity: 0,
    cadence: 0,
  };
  for (const finding of findings) {
    const group = SCORE_GROUPS[finding.code];
    score[group] = roundScore(score[group] + finding.scoreImpact);
  }
  return Object.freeze({ ...score, total: roundScore(total) });
}

/** Arrange a fixed melody and supplied harmony as ergonomic organ layouts. */
export function arrangeOrgan(input: unknown): OrganResult {
  const value = validateRecord(input, ['melody', 'chords']);
  const melody = validateMelody(value.melody);
  const chords = validateChordSequence(value.chords);
  const profileName = parseOrganProfileName(value.profile);
  const profile = getOrganProfile(profileName);
  const options = parseOptions(value.options, profile);
  const keyHint = parseKeyHint(value.keyHint);
  const slices = parseSlices(melody, chords, profile.maxSlices);
  const firstChord = chords[0];
  if (firstChord === undefined) {
    throw new ValidationError('Chord sequence must not be empty', '$.chords');
  }
  const tonicPitchClass = pitchClass(keyHint?.tonic ?? firstChord.root);

  const counters = {
    layoutsEvaluated: 0,
    hardRejected: 0,
    statesExpanded: 0,
    statesPruned: 0,
  };
  const rejections = new Map<string, OrganRejection>();
  let states: readonly OrganState[] = [
    Object.freeze({ layouts: [], findings: [], score: 0, tie: 0 }),
  ];
  let tie = 1;

  slices.forEach((slice, sliceIndex) => {
    const hands = handLayouts(slice, profile, options);
    const pedals = pedalCandidates(slice, profile, options);
    const layouts: OrganLayout[] = [];
    for (const hand of hands) {
      for (const pedal of pedals) {
        layouts.push(
          Object.freeze({
            melody: slice.melody.pitch,
            rightHand: hand.rightHand,
            leftHand: hand.leftHand,
            pedal,
          }),
        );
      }
    }
    if (layouts.length === 0) {
      rejections.set(`${sliceIndex}:no-layout`, {
        rule: 'no-layout',
        sliceIndex,
        chordIndex: slice.chordIndex,
      });
      states = Object.freeze([]);
      return;
    }
    if (layouts.length > options.maxCombinationsPerSlice) {
      throw new ValidationError(
        `Chord slice ${sliceIndex} exceeds the ${options.maxCombinationsPerSlice}-layout budget`,
        '$.options.maxCombinationsPerSlice',
      );
    }

    const expanded: OrganState[] = [];
    for (const state of states) {
      const previousLayout = state.layouts.at(-1);
      const previous =
        previousLayout === undefined
          ? undefined
          : {
              chord: slices[sliceIndex - 1]?.chord ?? slice.chord,
              layout: previousLayout,
            };
      for (const layout of layouts) {
        counters.layoutsEvaluated += 1;
        const evaluation = evaluateOrganRules({
          sliceIndex,
          chord: slice.chord,
          layout,
          profile,
          tonicPitchClass,
          previous,
          isFinalSlice: sliceIndex === slices.length - 1,
        });
        if (evaluation.hardBlocked) {
          counters.hardRejected += 1;
          const hardFinding =
            evaluation.findings.find(
              (finding) => finding.severity === 'hard',
            ) ?? undefined;
          const rule = hardFinding?.code ?? 'no-layout';
          const key = `${sliceIndex}:${rule}`;
          if (!rejections.has(key)) {
            rejections.set(key, {
              rule,
              sliceIndex,
              chordIndex: slice.chordIndex,
            });
          }
          continue;
        }
        expanded.push(
          Object.freeze({
            layouts: Object.freeze([...state.layouts, layout]),
            findings: Object.freeze([
              ...state.findings,
              ...evaluation.findings.filter(
                (finding) => finding.severity !== 'disabled',
              ),
            ]),
            score: roundScore(state.score + evaluation.scoreImpact),
            tie,
          }),
        );
        tie += 1;
        counters.statesExpanded += 1;
      }
    }
    expanded.sort(compareStates);
    if (expanded.length > options.beamWidth) {
      counters.statesPruned += expanded.length - options.beamWidth;
    }
    states = Object.freeze(expanded.slice(0, options.beamWidth));
  });

  const search = Object.freeze({
    profile: profileName,
    slices: slices.length,
    layoutsEvaluated: counters.layoutsEvaluated,
    hardRejected: counters.hardRejected,
    statesExpanded: counters.statesExpanded,
    statesPruned: counters.statesPruned,
    beamWidth: options.beamWidth,
    maxCandidates: options.maxCandidates,
  });

  if (states.length === 0 || slices.length === 0) {
    const diagnostics: readonly OrganUnsatisfiableDiagnostic[] = Object.freeze(
      [...rejections.values()].map((rejection) =>
        Object.freeze({
          code: 'UNSATISFIABLE_CONSTRAINTS' as const,
          message: `No ${rejection.rule} organ layout satisfies the ${profileName} profile at this chord onset`,
          rule: rejection.rule,
          sliceIndex: rejection.sliceIndex,
          chordIndex: rejection.chordIndex,
          profile: profileName,
        }),
      ),
    );
    return Object.freeze({
      status: 'unsatisfiable',
      melody,
      candidates: Object.freeze([]),
      diagnostics,
      search,
    });
  }

  const ranked = [...states].sort(compareStates);
  const unique: OrganState[] = [];
  const signatures = new Set<string>();
  for (const state of ranked) {
    const signature = state.layouts.map(layoutSignature).join(';');
    if (!signatures.has(signature)) {
      signatures.add(signature);
      unique.push(state);
      if (unique.length === options.maxCandidates) {
        break;
      }
    }
  }

  return Object.freeze({
    status: 'success',
    melody,
    candidates: Object.freeze(
      unique.map((state, index) =>
        Object.freeze({
          rank: index + 1,
          profile: profileName,
          events: Object.freeze(
            state.layouts.map((layout, sliceIndex) => {
              const slice = slices[sliceIndex];
              if (slice === undefined) {
                throw new ValidationError(
                  'Invalid organ slice index',
                  '$.chords',
                );
              }
              return Object.freeze({
                chordIndex: slice.chordIndex,
                chord: slice.chord,
                start: slice.chord.start,
                duration: slice.chord.duration,
                melody: layout.melody,
                rightHand: layout.rightHand,
                leftHand: layout.leftHand,
                pedal: layout.pedal,
              });
            }),
          ),
          score: scoreFromFindings(state.findings, state.score),
          violations: Object.freeze(
            state.findings.filter(
              (finding): finding is OrganViolation =>
                finding.severity === 'soft',
            ),
          ),
        }),
      ),
    ),
    diagnostics: Object.freeze([]),
    search,
  });
}
