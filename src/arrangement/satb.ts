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
  getSatbProfile,
  parseSatbProfileName,
  type SatbProfile,
  type SatbProfileName,
  type SatbVoice,
} from '../profiles/satb-profiles.js';
import {
  evaluateSatbRules,
  SATB_VOICES,
  type SatbFindingCode,
  type SatbRuleFinding,
  type SatbVoicing,
} from './satb-rules.js';

/** One four-voice vertical slice at an exact chord onset. */
export interface SatbEvent {
  readonly chordIndex: number;
  readonly chord: TimedChord;
  readonly start: ExactTime;
  readonly duration: ExactTime;
  readonly soprano: SpelledPitch;
  readonly alto: SpelledPitch;
  readonly tenor: SpelledPitch;
  readonly bass: SpelledPitch;
}

/** Decomposed soft-score components plus their stable total. */
export interface SatbScore {
  readonly chordToneFit: number;
  readonly doubling: number;
  readonly spacing: number;
  readonly voiceMotion: number;
  readonly counterpoint: number;
  readonly cadence: number;
  readonly total: number;
}

/** Soft rule finding retained on a ranked candidate for inspection. */
export type SatbViolation = SatbRuleFinding & { readonly severity: 'soft' };

/** A ranked, fully checked four-part realization of the fixed soprano. */
export interface SatbCandidate {
  readonly rank: number;
  readonly profile: SatbProfileName;
  readonly events: readonly SatbEvent[];
  readonly score: SatbScore;
  readonly violations: readonly SatbViolation[];
}

/** Stable counters for the bounded SATB search. */
export interface SatbSearchStats {
  readonly profile: SatbProfileName;
  readonly slices: number;
  readonly combinationsEvaluated: number;
  readonly hardRejected: number;
  readonly statesExpanded: number;
  readonly statesPruned: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
}

/** Structured explanation of a hard-rule conflict. */
export interface SatbUnsatisfiableDiagnostic {
  readonly code: 'UNSATISFIABLE_CONSTRAINTS';
  readonly message: string;
  readonly rule: SatbFindingCode | 'no-candidate';
  readonly sliceIndex: number;
  readonly chordIndex: number;
  readonly profile: SatbProfileName;
}

/** Optional explicit search bounds; absent values come from the profile. */
export interface SatbOptions {
  readonly maxCandidates?: number;
  readonly beamWidth?: number;
  readonly maxPitchCandidatesPerVoice?: number;
  readonly maxCombinationsPerSlice?: number;
}

/** Successful deterministic SATB result. */
export interface SatbSuccess {
  readonly status: 'success';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly SatbCandidate[];
  readonly diagnostics: readonly SatbUnsatisfiableDiagnostic[];
  readonly search: SatbSearchStats;
}

/** Structured result when no voicing satisfies the configured hard rules. */
export interface SatbUnsatisfiable {
  readonly status: 'unsatisfiable';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly SatbCandidate[];
  readonly diagnostics: readonly SatbUnsatisfiableDiagnostic[];
  readonly search: SatbSearchStats;
}

/** Result of bounded SATB harmonization. */
export type SatbResult = SatbSuccess | SatbUnsatisfiable;

interface SatbKeyHint {
  readonly tonic: SpelledPitch;
  readonly mode: 'major' | 'minor';
}

interface SatbSlice {
  readonly chordIndex: number;
  readonly chord: TimedChord;
  readonly soprano: MelodyNote;
}

interface ParsedSatbOptions {
  readonly maxCandidates: number;
  readonly beamWidth: number;
  readonly maxPitchCandidatesPerVoice: number;
  readonly maxCombinationsPerSlice: number;
}

interface SatbState {
  readonly voicings: readonly SatbVoicing[];
  readonly findings: readonly SatbRuleFinding[];
  readonly score: number;
  readonly tie: number;
}

interface SatbRejection {
  readonly rule: SatbFindingCode | 'no-candidate';
  readonly sliceIndex: number;
  readonly chordIndex: number;
}

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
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

function parseOptions(input: unknown, profile: SatbProfile): ParsedSatbOptions {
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
    maxPitchCandidatesPerVoice: parseBoundedInteger(
      value?.maxPitchCandidatesPerVoice,
      profile.maxPitchCandidatesPerVoice,
      1,
      16,
      'maxPitchCandidatesPerVoice',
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

function parseKeyHint(input: unknown): SatbKeyHint | undefined {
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
): readonly SatbSlice[] {
  if (chords.length > maxSlices) {
    throw new ValidationError(
      `SATB is limited to ${maxSlices} chord slices`,
      '$.chords',
    );
  }
  return Object.freeze(
    chords.map((chord, chordIndex) => {
      const matches = melody.filter(
        (event): event is MelodyNote =>
          event.kind === 'note' &&
          compareExactTime(event.start, chord.start) === 0,
      );
      const soprano = matches[0];
      if (soprano === undefined) {
        throw new ValidationError(
          'No soprano note sounds at a chord onset',
          `$.chords[${chordIndex}].start`,
        );
      }
      return Object.freeze({ chordIndex, chord, soprano });
    }),
  );
}

function tonalCenter(
  keyHint: SatbKeyHint | undefined,
  chords: readonly TimedChord[],
): number {
  if (keyHint !== undefined) {
    return pitchClass(keyHint.tonic);
  }
  const first = chords[0];
  if (first === undefined) {
    throw new ValidationError('Chord sequence must not be empty', '$.chords');
  }
  return pitchClass(first.root);
}

function voiceCandidates(
  chord: TimedChord,
  voice: SatbVoice,
  profile: SatbProfile,
  limit: number,
): readonly SpelledPitch[] {
  const range = profile.ranges[voice];
  const low = Number(pitchHeight(range.low));
  const high = Number(pitchHeight(range.high));
  const byHeight = new Map<number, SpelledPitch>();
  for (const interval of CHORD_INTERVALS[chord.quality]) {
    const base = spellChordTone(chord.root, interval);
    for (let octave = base.octave - 2; octave <= base.octave + 2; octave += 1) {
      const pitch =
        octave === base.octave ? base : createSpelledPitch({ ...base, octave });
      const value = Number(pitchHeight(pitch));
      if (value >= low && value <= high) {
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
  const center = (low + high) / 2;
  const closest = [...pitches]
    .sort(
      (left, right) =>
        Math.abs(left[0] - center) - Math.abs(right[0] - center) ||
        left[0] - right[0],
    )
    .slice(0, limit)
    .sort((left, right) => left[0] - right[0]);
  return Object.freeze(closest.map(([, pitch]) => pitch));
}

function compareStates(left: SatbState, right: SatbState): number {
  if (left.score !== right.score) {
    return right.score - left.score;
  }
  if (left.findings.length !== right.findings.length) {
    return left.findings.length - right.findings.length;
  }
  return left.tie - right.tie;
}

function voicingSignature(voicing: SatbVoicing): string {
  return SATB_VOICES.map((voice) => {
    const pitch = voicing[voice];
    return `${pitch.letter}${pitch.accidental}${pitch.octave}`;
  }).join('|');
}

function candidateSignature(voicings: readonly SatbVoicing[]): string {
  return voicings.map(voicingSignature).join(';');
}

const SCORE_GROUPS: Readonly<
  Record<SatbFindingCode, keyof Omit<SatbScore, 'total'>>
> = Object.freeze({
  range: 'counterpoint',
  crossing: 'counterpoint',
  overlap: 'counterpoint',
  spacing: 'spacing',
  'parallel-perfect': 'counterpoint',
  'direct-perfect': 'counterpoint',
  'doubled-leading-tone': 'doubling',
  'chord-completeness': 'chordToneFit',
  'large-leap': 'voiceMotion',
  'leading-tone-resolution': 'voiceMotion',
  'root-doubling': 'doubling',
  'doubled-third': 'doubling',
  'soprano-chord-tone': 'chordToneFit',
  'root-position-bass': 'cadence',
  cadence: 'cadence',
});

function scoreFromFindings(
  findings: readonly SatbRuleFinding[],
  total: number,
): SatbScore {
  const score: {
    chordToneFit: number;
    doubling: number;
    spacing: number;
    voiceMotion: number;
    counterpoint: number;
    cadence: number;
  } = {
    chordToneFit: 0,
    doubling: 0,
    spacing: 0,
    voiceMotion: 0,
    counterpoint: 0,
    cadence: 0,
  };
  for (const finding of findings) {
    const group = SCORE_GROUPS[finding.code];
    score[group] = roundScore(score[group] + finding.scoreImpact);
  }
  return Object.freeze({ ...score, total: roundScore(total) });
}

/**
 * Harmonize a fixed soprano with bounded, explainable four-part voice leading.
 * Chord onsets and all soprano pitches/timings are fixed inputs.
 */
export function harmonizeSATB(input: unknown): SatbResult {
  const value = validateRecord(input, ['melody', 'chords']);
  const melody = validateMelody(value.melody);
  const chords = validateChordSequence(value.chords);
  const profileName = parseSatbProfileName(value.profile);
  const profile = getSatbProfile(profileName);
  const options = parseOptions(value.options, profile);
  const keyHint = parseKeyHint(value.keyHint);
  const slices = parseSlices(melody, chords, profile.maxSlices);
  const tonicPitchClass = tonalCenter(keyHint, chords);
  const leadingTonePitchClass = (tonicPitchClass + 11) % 12;

  const counters = {
    combinationsEvaluated: 0,
    hardRejected: 0,
    statesExpanded: 0,
    statesPruned: 0,
  };
  const rejections = new Map<string, SatbRejection>();
  let states: readonly SatbState[] = [
    Object.freeze({ voicings: [], findings: [], score: 0, tie: 0 }),
  ];
  let tie = 1;

  slices.forEach((slice, sliceIndex) => {
    const alto = voiceCandidates(
      slice.chord,
      'alto',
      profile,
      options.maxPitchCandidatesPerVoice,
    );
    const tenor = voiceCandidates(
      slice.chord,
      'tenor',
      profile,
      options.maxPitchCandidatesPerVoice,
    );
    const bass = voiceCandidates(
      slice.chord,
      'bass',
      profile,
      options.maxPitchCandidatesPerVoice,
    );
    const combos: SatbVoicing[] = [];
    for (const altoPitch of alto) {
      for (const tenorPitch of tenor) {
        for (const bassPitch of bass) {
          combos.push(
            Object.freeze({
              soprano: slice.soprano.pitch,
              alto: altoPitch,
              tenor: tenorPitch,
              bass: bassPitch,
            }),
          );
        }
      }
    }
    if (combos.length > options.maxCombinationsPerSlice) {
      throw new ValidationError(
        `Chord slice ${sliceIndex} exceeds the ${options.maxCombinationsPerSlice}-combination budget`,
        '$.options.maxCombinationsPerSlice',
      );
    }

    const expanded: SatbState[] = [];
    for (const state of states) {
      const last = state.voicings.at(-1);
      const previous =
        last === undefined
          ? undefined
          : {
              chord: slices[sliceIndex - 1]?.chord ?? slice.chord,
              voicing: last,
            };
      for (const voicing of combos) {
        counters.combinationsEvaluated += 1;
        const evaluation = evaluateSatbRules({
          sliceIndex,
          chord: slice.chord,
          voicing,
          profile,
          tonicPitchClass,
          leadingTonePitchClass,
          previous,
          isFinalSlice: sliceIndex === slices.length - 1,
        });
        if (evaluation.hardBlocked) {
          counters.hardRejected += 1;
          const hardFinding =
            evaluation.findings.find(
              (finding) => finding.severity === 'hard',
            ) ?? undefined;
          const rule = hardFinding?.code ?? 'no-candidate';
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
            voicings: Object.freeze([...state.voicings, voicing]),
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
    combinationsEvaluated: counters.combinationsEvaluated,
    hardRejected: counters.hardRejected,
    statesExpanded: counters.statesExpanded,
    statesPruned: counters.statesPruned,
    beamWidth: options.beamWidth,
    maxCandidates: options.maxCandidates,
  });

  if (states.length === 0 || slices.length === 0) {
    const diagnostics: readonly SatbUnsatisfiableDiagnostic[] = Object.freeze(
      [...rejections.values()].map((rejection) =>
        Object.freeze({
          code: 'UNSATISFIABLE_CONSTRAINTS' as const,
          message: `No ${rejection.rule} voicing satisfies the ${profileName} profile at this chord onset`,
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
  const unique: SatbState[] = [];
  const signatures = new Set<string>();
  for (const state of ranked) {
    const signature = candidateSignature(state.voicings);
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
            state.voicings.map((voicing, sliceIndex) => {
              const slice = slices[sliceIndex];
              if (slice === undefined) {
                throw new ValidationError(
                  'Invalid SATB slice index',
                  '$.chords',
                );
              }
              return Object.freeze({
                chordIndex: slice.chordIndex,
                chord: slice.chord,
                start: slice.chord.start,
                duration: slice.chord.duration,
                soprano: voicing.soprano,
                alto: voicing.alto,
                tenor: voicing.tenor,
                bass: voicing.bass,
              });
            }),
          ),
          score: scoreFromFindings(state.findings, state.score),
          violations: Object.freeze(
            state.findings.filter(
              (finding): finding is SatbViolation =>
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
