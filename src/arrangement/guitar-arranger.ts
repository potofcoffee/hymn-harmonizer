import { classifyMelodyTones } from '../analysis/non-chord-tone.js';
import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyEvent } from '../core/melody.js';
import { createSpelledPitch, pitchClass } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import {
  addExactTime,
  compareExactTime,
  exactTimeToString,
} from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';
import { validateChordSequence } from '../harmony/chord.js';
import type { ChordQuality, TimedChord } from '../harmony/chord.js';
import {
  getGuitarProfile,
  parseGuitarProfileName,
} from '../profiles/guitar-profiles.js';
import type {
  GuitarProfile,
  GuitarProfileName,
} from '../profiles/guitar-profiles.js';
import {
  canonicalPitchClassSpelling,
  formatChordLabel,
  formatPitchClassChordLabel,
  parseChordLabelNotation,
} from './guitar-labels.js';
import type { ChordLabelNotation } from './guitar-labels.js';
import {
  GUITAR_WEIGHTS,
  generateShapesForPitchClass,
  guitarTransitionCost,
  parseShapeConstraints,
} from './guitar-shapes.js';
import type { GuitarShape, GuitarShapeConstraints } from './guitar-shapes.js';

/** One timed sounding chord realized as a checked capo-relative shape. */
export interface GuitarChordEvent {
  readonly sounding: TimedChord;
  readonly shape: GuitarShape;
  readonly writtenRoot: SpelledPitch;
  readonly shapeLabel: string;
  readonly soundingLabel: string;
  readonly start: ExactTime;
  readonly duration: ExactTime;
}

/** Decomposed, documented ranking components for one arrangement. */
export interface GuitarArrangementScore {
  readonly shapeCost: number;
  readonly transitionCost: number;
  readonly capoPenalty: number;
  readonly total: number;
}

/** A ranked, fully playable guitar realization of the supplied harmony. */
export interface GuitarArrangementCandidate {
  readonly rank: number;
  readonly capo: number;
  readonly profile: GuitarProfileName;
  readonly notation: ChordLabelNotation;
  readonly events: readonly GuitarChordEvent[];
  readonly score: GuitarArrangementScore;
}

/** Stable counters for the bounded capo and shape search. */
export interface GuitarArrangementSearchStats {
  readonly profile: GuitarProfileName;
  readonly notation: ChordLabelNotation;
  readonly caposEvaluated: number;
  readonly shapeQueries: number;
  readonly shapeCacheHits: number;
  readonly shapesPerChord: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
  readonly statesExpanded: number;
  readonly statesPruned: number;
}

/** Machine-readable reasons a supplied chord sequence cannot be realized. */
export type GuitarUnsatisfiableCode =
  'NO_PLAYABLE_SHAPE' | 'NO_SHAPE_FOR_FIXED_CAPO' | 'NO_CAPO_FOR_SEQUENCE';

/** Structured diagnostic; chordIndex -1 describes a sequence-level failure. */
export interface GuitarUnsatisfiableDiagnostic {
  readonly code: GuitarUnsatisfiableCode;
  readonly message: string;
  readonly chordIndex: number;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
  readonly capo: number | null;
  readonly profile: GuitarProfileName;
}

/** Optional explicit bounds; omitted values come from the selected profile. */
export interface GuitarArrangementOptions {
  readonly maxCandidates?: number;
  readonly beamWidth?: number;
  readonly shapesPerChord?: number;
  readonly maxCapo?: number;
}

/** Successful deterministic arrangement result. */
export interface GuitarArrangementSuccess {
  readonly status: 'success';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly GuitarArrangementCandidate[];
  readonly diagnostics: readonly GuitarUnsatisfiableDiagnostic[];
  readonly search: GuitarArrangementSearchStats;
}

/** Structured result when no playable arrangement satisfies the profile and capo. */
export interface GuitarArrangementUnsatisfiable {
  readonly status: 'unsatisfiable';
  readonly melody: readonly MelodyEvent[];
  readonly candidates: readonly GuitarArrangementCandidate[];
  readonly diagnostics: readonly GuitarUnsatisfiableDiagnostic[];
  readonly search: GuitarArrangementSearchStats;
}

/** Result of bounded guitar arrangement. */
export type GuitarArrangementResult =
  GuitarArrangementSuccess | GuitarArrangementUnsatisfiable;

interface ParsedOptions {
  readonly maxCandidates: number;
  readonly beamWidth: number;
  readonly shapesPerChord: number;
  readonly maxCapo: number;
}

interface SearchState {
  readonly events: readonly GuitarChordEvent[];
  readonly shapeCost: number;
  readonly transitionCost: number;
  readonly lastFrets: readonly number[];
  readonly tie: number;
}

interface CandidateDraft {
  readonly capo: number;
  readonly events: readonly GuitarChordEvent[];
  readonly score: GuitarArrangementScore;
  readonly signature: string;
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

function parseOptions(input: unknown, profile: GuitarProfile): ParsedOptions {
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
    shapesPerChord: parseBoundedInteger(
      value?.shapesPerChord,
      profile.shapesPerChord,
      1,
      16,
      'shapesPerChord',
    ),
    maxCapo: parseBoundedInteger(
      value?.maxCapo,
      profile.maxCapo,
      0,
      12,
      'maxCapo',
    ),
  });
}

function parseFixedCapo(input: unknown, maxCapo: number): number | undefined {
  if (input === undefined) {
    return undefined;
  }
  if (
    typeof input !== 'number' ||
    !Number.isSafeInteger(input) ||
    input < 0 ||
    input > maxCapo
  ) {
    throw new ValidationError(
      `capo must be an integer from 0 through ${maxCapo}`,
      '$.capo',
    );
  }
  return input;
}

function parseSimplifyRepeatedChords(input: unknown): boolean {
  if (input === undefined) {
    return true;
  }
  if (typeof input !== 'boolean') {
    throw new ValidationError(
      'simplifyRepeatedChords must be a boolean',
      '$.simplifyRepeatedChords',
    );
  }
  return input;
}

function sameSpelling(left: SpelledPitch, right: SpelledPitch): boolean {
  return (
    left.letter === right.letter &&
    left.accidental === right.accidental &&
    left.octave === right.octave
  );
}

/**
 * Merge only contiguous, identically spelled and qualified chords.
 * This preserves harmony; no harmonic event is invented or removed.
 */
function mergeRepeatedChords(
  chords: readonly TimedChord[],
): readonly TimedChord[] {
  const merged: TimedChord[] = [];
  for (const chord of chords) {
    const last = merged.at(-1);
    const contiguous =
      last !== undefined &&
      compareExactTime(addExactTime(last.start, last.duration), chord.start) ===
        0;
    if (
      last !== undefined &&
      contiguous &&
      sameSpelling(last.root, chord.root) &&
      last.quality === chord.quality
    ) {
      merged[merged.length - 1] = Object.freeze({
        ...last,
        duration: addExactTime(last.duration, chord.duration),
      });
    } else {
      merged.push(chord);
    }
  }
  return Object.freeze(merged);
}

function makeEvent(
  chord: TimedChord,
  shape: GuitarShape,
  capo: number,
  notation: ChordLabelNotation,
): GuitarChordEvent {
  const spelling = canonicalPitchClassSpelling(shape.rootPitchClass, notation);
  const writtenRoot = createSpelledPitch({
    ...spelling,
    octave: chord.root.octave,
  });
  return Object.freeze({
    sounding: chord,
    shape,
    writtenRoot,
    shapeLabel: formatPitchClassChordLabel(
      shape.rootPitchClass,
      chord.quality,
      notation,
    ),
    soundingLabel: formatChordLabel(chord.root, chord.quality, notation),
    start: chord.start,
    duration: chord.duration,
  });
}

function compareStates(left: SearchState, right: SearchState): number {
  const leftLocal = left.shapeCost + left.transitionCost;
  const rightLocal = right.shapeCost + right.transitionCost;
  if (leftLocal !== rightLocal) {
    return leftLocal - rightLocal;
  }
  if (left.transitionCost !== right.transitionCost) {
    return left.transitionCost - right.transitionCost;
  }
  return left.tie - right.tie;
}

function maxShapeFret(shape: GuitarShape): number {
  return shape.frets.reduce((maximum, fret) => Math.max(maximum, fret), 0);
}

function eventSignature(event: GuitarChordEvent): string {
  return `${event.shapeLabel}@${exactTimeToString(event.start)}+${exactTimeToString(event.duration)}:${event.shape.frets.join(',')}`;
}

function candidateSignature(draft: CandidateDraft): string {
  return `${draft.capo}|${draft.events.map(eventSignature).join(';')}`;
}

function compareDrafts(left: CandidateDraft, right: CandidateDraft): number {
  if (left.score.total !== right.score.total) {
    return left.score.total - right.score.total;
  }
  if (left.score.transitionCost !== right.score.transitionCost) {
    return left.score.transitionCost - right.score.transitionCost;
  }
  if (left.capo !== right.capo) {
    return left.capo - right.capo;
  }
  if (left.signature !== right.signature) {
    return left.signature < right.signature ? -1 : 1;
  }
  return 0;
}

function diagnostic(
  code: GuitarUnsatisfiableCode,
  message: string,
  chord: TimedChord,
  chordIndex: number,
  capo: number | undefined,
  profile: GuitarProfileName,
): GuitarUnsatisfiableDiagnostic {
  return Object.freeze({
    code,
    message,
    chordIndex,
    root: chord.root,
    quality: chord.quality,
    capo: capo ?? null,
    profile,
  });
}

/**
 * Validate supplied harmony and realize it as bounded, deterministic, playable
 * guitar shapes. Capo and shape choices never alter the sounding chords.
 */
export function arrangeGuitar(input: unknown): GuitarArrangementResult {
  const value = validateRecord(input, ['melody', 'chords']);
  const melody = validateMelody(value.melody);
  const chords = validateChordSequence(value.chords);
  classifyMelodyTones(melody, chords);
  const profileName = parseGuitarProfileName(value.profile);
  const profile = getGuitarProfile(profileName);
  const notation = parseChordLabelNotation(value.notation);
  const options = parseOptions(value.options, profile);
  const fixedCapo = parseFixedCapo(value.capo, options.maxCapo);
  const simplify = parseSimplifyRepeatedChords(value.simplifyRepeatedChords);
  const constraints: GuitarShapeConstraints =
    value.constraints === undefined
      ? profile.constraints
      : parseShapeConstraints(value.constraints, '$.constraints');
  const events = simplify ? mergeRepeatedChords(chords) : chords;

  const capos =
    fixedCapo === undefined
      ? Array.from({ length: options.maxCapo + 1 }, (_, index) => index)
      : [fixedCapo];
  const cache = new Map<string, readonly GuitarShape[]>();
  const stats = {
    caposEvaluated: 0,
    shapeQueries: 0,
    shapeCacheHits: 0,
    statesExpanded: 0,
    statesPruned: 0,
  };
  const drafts: CandidateDraft[] = [];
  const availableChords = new Set<number>();
  let completedCapos = 0;

  for (const capo of capos) {
    stats.caposEvaluated += 1;
    const shapeOptions: (readonly GuitarShape[])[] = [];
    const failingChords: number[] = [];
    events.forEach((chord, index) => {
      const writtenPitchClass = (pitchClass(chord.root) - capo + 12) % 12;
      const key = `${writtenPitchClass}:${chord.quality}`;
      let shapes = cache.get(key);
      if (shapes === undefined) {
        shapes = generateShapesForPitchClass(
          writtenPitchClass,
          chord.quality,
          constraints,
        );
        cache.set(key, shapes);
        stats.shapeQueries += 1;
      } else {
        stats.shapeCacheHits += 1;
      }
      const playable = shapes.filter(
        (shape) => capo + maxShapeFret(shape) <= profile.maxAbsoluteFret,
      );
      if (playable.length === 0) {
        failingChords.push(index);
      } else {
        availableChords.add(index);
      }
      shapeOptions.push(playable.slice(0, options.shapesPerChord));
    });

    if (failingChords.length > 0) {
      if (fixedCapo !== undefined) {
        return Object.freeze({
          status: 'unsatisfiable',
          melody,
          candidates: Object.freeze([]),
          diagnostics: Object.freeze(
            failingChords.map((index) => {
              const chord = events[index];
              if (chord === undefined) {
                throw new ValidationError('Invalid chord index', '$.chords');
              }
              return diagnostic(
                'NO_SHAPE_FOR_FIXED_CAPO',
                `No playable ${chord.quality} shape sounds the requested chord with capo ${capo} under the ${profileName} profile`,
                chord,
                index,
                capo,
                profileName,
              );
            }),
          ),
          search: Object.freeze({
            profile: profileName,
            notation,
            caposEvaluated: stats.caposEvaluated,
            shapeQueries: stats.shapeQueries,
            shapeCacheHits: stats.shapeCacheHits,
            shapesPerChord: options.shapesPerChord,
            beamWidth: options.beamWidth,
            maxCandidates: options.maxCandidates,
            statesExpanded: stats.statesExpanded,
            statesPruned: stats.statesPruned,
          }),
        });
      }
      continue;
    }

    const firstOptions = shapeOptions[0];
    const firstChord = events[0];
    if (firstOptions === undefined || firstChord === undefined) {
      continue;
    }
    let states: readonly SearchState[] = firstOptions.map((shape) =>
      Object.freeze({
        events: Object.freeze([makeEvent(firstChord, shape, capo, notation)]),
        shapeCost: shape.cost,
        transitionCost: 0,
        lastFrets: shape.frets,
        tie: 0,
      }),
    );
    let tie = states.length;

    for (let index = 1; index < events.length; index += 1) {
      const chord = events[index];
      const choices = shapeOptions[index];
      if (chord === undefined || choices === undefined) {
        throw new ValidationError('Invalid chord index', '$.chords');
      }
      const expanded: SearchState[] = [];
      for (const state of states) {
        for (const shape of choices) {
          const transitionCost = guitarTransitionCost(
            state.lastFrets,
            shape.frets,
          );
          expanded.push(
            Object.freeze({
              events: Object.freeze([
                ...state.events,
                makeEvent(chord, shape, capo, notation),
              ]),
              shapeCost: roundScore(state.shapeCost + shape.cost),
              transitionCost: roundScore(state.transitionCost + transitionCost),
              lastFrets: shape.frets,
              tie,
            }),
          );
          tie += 1;
          stats.statesExpanded += 1;
        }
      }
      expanded.sort(compareStates);
      if (expanded.length > options.beamWidth) {
        stats.statesPruned += expanded.length - options.beamWidth;
      }
      states = Object.freeze(expanded.slice(0, options.beamWidth));
    }

    if (states.length === 0) {
      continue;
    }
    completedCapos += 1;
    const capoPenalty = roundScore(capo * GUITAR_WEIGHTS.capoPerFret);
    for (const state of states) {
      drafts.push(
        Object.freeze({
          capo,
          events: state.events,
          score: Object.freeze({
            shapeCost: state.shapeCost,
            transitionCost: state.transitionCost,
            capoPenalty,
            total: roundScore(
              state.shapeCost + state.transitionCost + capoPenalty,
            ),
          }),
          signature: '',
        }),
      );
    }
  }

  const withSignatures: CandidateDraft[] = drafts.map((draft) =>
    Object.freeze({ ...draft, signature: candidateSignature(draft) }),
  );
  withSignatures.sort(compareDrafts);
  const unique: CandidateDraft[] = [];
  const seen = new Set<string>();
  for (const draft of withSignatures) {
    if (!seen.has(draft.signature)) {
      seen.add(draft.signature);
      unique.push(draft);
      if (unique.length === options.maxCandidates) {
        break;
      }
    }
  }

  const search = Object.freeze({
    profile: profileName,
    notation,
    caposEvaluated: stats.caposEvaluated,
    shapeQueries: stats.shapeQueries,
    shapeCacheHits: stats.shapeCacheHits,
    shapesPerChord: options.shapesPerChord,
    beamWidth: options.beamWidth,
    maxCandidates: options.maxCandidates,
    statesExpanded: stats.statesExpanded,
    statesPruned: stats.statesPruned,
  });

  const missingChords = events
    .map((chord, index) => ({ chord, index }))
    .filter(({ index }) => !availableChords.has(index));

  if (missingChords.length > 0 || completedCapos === 0) {
    const diagnostics: GuitarUnsatisfiableDiagnostic[] = missingChords.map(
      ({ chord, index }) =>
        diagnostic(
          'NO_PLAYABLE_SHAPE',
          `No capo within the ${profileName} profile yields a playable ${chord.quality} shape for this chord`,
          chord,
          index,
          undefined,
          profileName,
        ),
    );
    if (diagnostics.length === 0) {
      const chord = events[0];
      if (chord === undefined) {
        throw new ValidationError('Invalid chord sequence', '$.chords');
      }
      diagnostics.push(
        diagnostic(
          'NO_CAPO_FOR_SEQUENCE',
          'No single capo yields a playable shape for every chord under the selected profile',
          chord,
          -1,
          undefined,
          profileName,
        ),
      );
    }
    return Object.freeze({
      status: 'unsatisfiable',
      melody,
      candidates: Object.freeze([]),
      diagnostics: Object.freeze(diagnostics),
      search,
    });
  }

  return Object.freeze({
    status: 'success',
    melody,
    candidates: Object.freeze(
      unique.map((draft, index) =>
        Object.freeze({
          rank: index + 1,
          capo: draft.capo,
          profile: profileName,
          notation,
          events: draft.events,
          score: draft.score,
        }),
      ),
    ),
    diagnostics: Object.freeze([]),
    search,
  });
}
