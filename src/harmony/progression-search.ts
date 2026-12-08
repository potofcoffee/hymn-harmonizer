import { classifyMelodyMotion } from '../analysis/non-chord-tone.js';
import { prepareTonalInput } from '../analysis/key-analysis.js';
import type {
  KeyAnalysisCandidate,
  PreparedTonalInput,
  TonalKey,
} from '../analysis/key-analysis.js';
import { ValidationError } from '../core/errors.js';
import type { MelodyEvent, MelodyNote } from '../core/melody.js';
import { createSpelledPitch, pitchClass } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import {
  addExactTime,
  compareExactTime,
  exactTimeToString,
  parseExactTime,
  subtractExactTime,
} from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';
import { isChordQuality } from './chord.js';
import type { ChordQuality, TimedChord } from './chord.js';

/** A hard chord spelling/quality constraint at a melody note onset. */
export interface PinnedChordHint {
  readonly at: ExactTime;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
}

/** Explicit options for deterministic bounded progression search. */
export interface ProgressionSearchOptions {
  readonly maxCandidates: number;
  readonly beamWidth: number;
  readonly maxKeyCandidates: number;
}

/** Weighted score components for one generated progression. */
export interface ProgressionScore {
  readonly melodyFit: number;
  readonly keyFit: number;
  readonly cadenceBonus: number;
  readonly changePenalty: number;
  readonly total: number;
}

/** One ranked diatonic triad progression with its tonal interpretation. */
export interface ProgressionCandidate {
  readonly rank: number;
  readonly key: KeyAnalysisCandidate;
  readonly chords: readonly TimedChord[];
  readonly degrees: readonly string[];
  readonly score: ProgressionScore;
}

/** Stable bounded-search work counters. */
export interface ProgressionSearchStats {
  readonly beamWidth: number;
  readonly maxCandidates: number;
  readonly maxKeyCandidates: number;
  readonly keysSearched: number;
  readonly expandedStates: number;
  readonly prunedStates: number;
}

/** Machine-readable explanation for a hard-constraint conflict. */
export interface UnsatisfiableDiagnostic {
  readonly code: 'UNSATISFIABLE_CONSTRAINTS';
  readonly message: string;
  readonly pinnedChordCount: number;
  readonly keyHintApplied: boolean;
}

/** Successful deterministic generation result. */
export interface ProgressionGenerationSuccess {
  readonly status: 'success';
  readonly melody: readonly MelodyEvent[];
  readonly keyCandidates: readonly KeyAnalysisCandidate[];
  readonly candidates: readonly ProgressionCandidate[];
  readonly diagnostics: readonly UnsatisfiableDiagnostic[];
  readonly search: ProgressionSearchStats;
}

/** Structured result when no progression satisfies all hard constraints. */
export interface ProgressionGenerationUnsatisfiable {
  readonly status: 'unsatisfiable';
  readonly melody: readonly MelodyEvent[];
  readonly keyCandidates: readonly KeyAnalysisCandidate[];
  readonly candidates: readonly ProgressionCandidate[];
  readonly diagnostics: readonly UnsatisfiableDiagnostic[];
  readonly search: ProgressionSearchStats;
}

/** Result of bounded progression generation. */
export type ProgressionGenerationResult =
  ProgressionGenerationSuccess | ProgressionGenerationUnsatisfiable;

interface DiatonicChord {
  readonly degree: number;
  readonly degreeLabel: string;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
}

interface PinnedHintAtNote extends PinnedChordHint {
  readonly eventIndex: number;
}

interface ChosenChord {
  readonly degree: number;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
  readonly degreeLabel: string;
}

interface SearchPath {
  readonly prior: SearchPath | undefined;
  readonly choice: ChosenChord;
}

interface SearchState {
  readonly currentDegree: number;
  readonly previousDistinctDegree: number | undefined;
  readonly path: SearchPath | undefined;
  readonly melodyFit: number;
  readonly cadenceBonus: number;
  readonly changePenalty: number;
  readonly keyFit: number;
  readonly changeCount: number;
  readonly tieOrder: number;
}

type ParsedOptions = ProgressionSearchOptions;

const MAX_HARMONIC_CHANGE_POINTS = 64;
const MAX_PINNED_CHORDS = 64;
const MAX_BEAM_WIDTH = 64;
const MAX_RETURNED_CANDIDATES = 20;
const MAX_SEARCHED_KEYS = 24;
const MAJOR_QUALITIES: readonly ChordQuality[] = [
  'major',
  'minor',
  'minor',
  'major',
  'major',
  'minor',
  'diminished',
];
const MINOR_QUALITIES: readonly ChordQuality[] = [
  'minor',
  'diminished',
  'major',
  'minor',
  'major',
  'major',
  'diminished',
];
const MAJOR_DEGREES = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] as const;
const MINOR_DEGREES = ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'vii°'] as const;
const CHORD_INTERVALS: Readonly<Record<ChordQuality, readonly number[]>> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  'major-seventh': [0, 4, 7, 11],
  'dominant-seventh': [0, 4, 7, 10],
  'minor-seventh': [0, 3, 7, 10],
  'diminished-seventh': [0, 3, 6, 9],
  'half-diminished-seventh': [0, 3, 6, 10],
};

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

function parseOptions(input: unknown): ParsedOptions {
  if (input === undefined) {
    return { maxCandidates: 5, beamWidth: 32, maxKeyCandidates: 6 };
  }
  const value = validateRecord(input, [], '$.options');
  return {
    maxCandidates: parseBoundedInteger(
      value.maxCandidates,
      5,
      1,
      MAX_RETURNED_CANDIDATES,
      'maxCandidates',
    ),
    beamWidth: parseBoundedInteger(
      value.beamWidth,
      32,
      1,
      MAX_BEAM_WIDTH,
      'beamWidth',
    ),
    maxKeyCandidates: parseBoundedInteger(
      value.maxKeyCandidates,
      6,
      1,
      MAX_SEARCHED_KEYS,
      'maxKeyCandidates',
    ),
  };
}

function parseHarmonicChangePoints(
  input: unknown,
  prepared: PreparedTonalInput,
): ReadonlySet<number> {
  if (input === undefined) {
    const points = new Set<number>();
    const firstNote = prepared.notes[0];
    if (firstNote === undefined) {
      throw new ValidationError(
        'Melody must include a sounding note',
        '$.melody',
      );
    }
    prepared.melody.forEach((event, eventIndex) => {
      if (
        event.kind === 'note' &&
        (event === firstNote ||
          classifyMelodyMotion(prepared.melody, eventIndex) === undefined)
      ) {
        points.add(eventIndex);
      }
    });
    if (points.size > MAX_HARMONIC_CHANGE_POINTS) {
      throw new ValidationError(
        'Default harmonic rhythm exceeds 64 change points; provide an explicit bounded rhythm',
        '$.harmonicChangePoints',
      );
    }
    return points;
  }
  if (!Array.isArray(input)) {
    throw new ValidationError(
      'Harmonic change points must be an array',
      '$.harmonicChangePoints',
    );
  }
  if (input.length > MAX_HARMONIC_CHANGE_POINTS) {
    throw new ValidationError(
      'Harmonic change points exceed 64 entries',
      '$.harmonicChangePoints',
    );
  }
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Harmonic change points may not be missing',
        `$.harmonicChangePoints[${index}]`,
      );
    }
  }
  const firstNote = prepared.notes[0];
  if (firstNote === undefined) {
    throw new ValidationError(
      'Melody must include a sounding note',
      '$.melody',
    );
  }
  const points = new Set<number>();
  let previous: ExactTime | undefined;
  input.forEach((rawPoint: unknown, index: number) => {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Harmonic change points may not be missing',
        `$.harmonicChangePoints[${index}]`,
      );
    }
    const point = parseExactTime(rawPoint, `$.harmonicChangePoints[${index}]`);
    if (previous !== undefined && compareExactTime(point, previous) <= 0) {
      throw new ValidationError(
        'Harmonic change points must be strictly increasing',
        `$.harmonicChangePoints[${index}]`,
      );
    }
    const noteIndex = prepared.melody.findIndex(
      (event) =>
        event.kind === 'note' && compareExactTime(event.start, point) === 0,
    );
    if (noteIndex < 0) {
      throw new ValidationError(
        'Harmonic change point must match a sounding note onset',
        `$.harmonicChangePoints[${index}]`,
      );
    }
    points.add(noteIndex);
    previous = point;
  });
  if (
    !points.has(prepared.melody.findIndex((event) => event.kind === 'note'))
  ) {
    throw new ValidationError(
      'Harmonic change points must include the first sounding note',
      '$.harmonicChangePoints',
    );
  }
  return points;
}

function parsePinnedChords(
  input: unknown,
  prepared: PreparedTonalInput,
): ReadonlyMap<number, readonly PinnedHintAtNote[]> {
  if (input === undefined) {
    return new Map();
  }
  if (!Array.isArray(input)) {
    throw new ValidationError(
      'Pinned chords must be an array',
      '$.pinnedChords',
    );
  }
  if (input.length > MAX_PINNED_CHORDS) {
    throw new ValidationError(
      'Pinned chords exceed 64 entries',
      '$.pinnedChords',
    );
  }
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Pinned chords may not be missing',
        `$.pinnedChords[${index}]`,
      );
    }
  }
  const grouped = new Map<number, PinnedHintAtNote[]>();
  let previousAt: ExactTime | undefined;
  input.forEach((rawPin: unknown, index: number) => {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Pinned chords may not be missing',
        `$.pinnedChords[${index}]`,
      );
    }
    const path = `$.pinnedChords[${index}]`;
    const value = validateRecord(rawPin, ['at', 'root', 'quality'], path);
    const at = parseExactTime(value.at, `${path}.at`);
    if (previousAt !== undefined && compareExactTime(at, previousAt) < 0) {
      throw new ValidationError(
        'Pinned chords must be ordered by onset',
        `${path}.at`,
      );
    }
    const eventIndex = prepared.melody.findIndex(
      (event) =>
        event.kind === 'note' && compareExactTime(event.start, at) === 0,
    );
    if (eventIndex < 0) {
      throw new ValidationError(
        'Pinned chord onset must match a sounding note onset',
        `${path}.at`,
      );
    }
    let root: SpelledPitch;
    try {
      root = createSpelledPitch(value.root);
    } catch (error) {
      if (error instanceof ValidationError) {
        throw new ValidationError(error.message, `${path}.root`);
      }
      throw error;
    }
    if (!isChordQuality(value.quality)) {
      throw new ValidationError(
        'Unsupported pinned chord quality',
        `${path}.quality`,
      );
    }
    const pin = Object.freeze({ at, root, quality: value.quality, eventIndex });
    const existing = grouped.get(eventIndex) ?? [];
    existing.push(pin);
    grouped.set(eventIndex, existing);
    previousAt = at;
  });
  return new Map(
    [...grouped.entries()].map(([index, pins]) => [index, Object.freeze(pins)]),
  );
}

function buildDiatonicChords(key: TonalKey): readonly DiatonicChord[] {
  const labels = key.mode === 'major' ? MAJOR_DEGREES : MINOR_DEGREES;
  const qualities = key.mode === 'major' ? MAJOR_QUALITIES : MINOR_QUALITIES;
  return Object.freeze(
    key.scale.map((scaleRoot, index) => {
      const degree = index + 1;
      let root = scaleRoot;
      if (key.mode === 'minor' && degree === 7) {
        root = createSpelledPitch({
          ...scaleRoot,
          accidental: scaleRoot.accidental + 1,
        });
      }
      const quality = qualities[index];
      const degreeLabel = labels[index];
      if (quality === undefined || degreeLabel === undefined) {
        throw new ValidationError(
          'Unable to build diatonic chord vocabulary',
          '$.keyHint',
        );
      }
      return Object.freeze({ degree, degreeLabel, root, quality });
    }),
  );
}

function isChordTone(note: MelodyNote, chord: DiatonicChord): boolean {
  const interval = (pitchClass(note.pitch) - pitchClass(chord.root) + 12) % 12;
  return CHORD_INTERVALS[chord.quality].includes(interval);
}

function matchesPins(
  chord: DiatonicChord,
  pins: readonly PinnedHintAtNote[],
): boolean {
  if (pins.length === 0) {
    return true;
  }
  const first = pins[0];
  if (first === undefined) {
    return true;
  }
  return pins.every(
    (pin) =>
      pitchClass(chord.root) === pitchClass(pin.root) &&
      chord.quality === pin.quality &&
      pin.root.letter === first.root.letter &&
      pin.root.accidental === first.root.accidental &&
      pin.quality === first.quality,
  );
}

function compareStates(left: SearchState, right: SearchState): number {
  const leftTotal =
    left.melodyFit + left.keyFit + left.cadenceBonus + left.changePenalty;
  const rightTotal =
    right.melodyFit + right.keyFit + right.cadenceBonus + right.changePenalty;
  if (leftTotal !== rightTotal) {
    return rightTotal - leftTotal;
  }
  if (left.changeCount !== right.changeCount) {
    return left.changeCount - right.changeCount;
  }
  return left.tieOrder - right.tieOrder;
}

function pathChoices(path: SearchPath | undefined): readonly ChosenChord[] {
  const choices: ChosenChord[] = [];
  let cursor = path;
  while (cursor !== undefined) {
    choices.push(cursor.choice);
    cursor = cursor.prior;
  }
  choices.reverse();
  return choices;
}

function exposeKey(key: TonalKey): KeyAnalysisCandidate {
  return Object.freeze({
    tonic: key.tonic,
    mode: key.mode,
    inScaleNoteCount: key.inScaleNoteCount,
    outOfScaleNoteCount: key.outOfScaleNoteCount,
    tonicPhraseEndingCount: key.tonicPhraseEndingCount,
    evidenceScore: key.evidenceScore,
  });
}

function progressionFromState(
  key: TonalKey,
  notes: readonly MelodyNote[],
  state: SearchState,
): ProgressionCandidate | undefined {
  const choices = pathChoices(state.path);
  if (choices.length !== notes.length || choices.length === 0) {
    return undefined;
  }
  const starts: { readonly noteIndex: number; readonly chord: ChosenChord }[] =
    [];
  choices.forEach((choice, noteIndex) => {
    const previous = starts.at(-1)?.chord;
    if (
      previous === undefined ||
      previous.root.letter !== choice.root.letter ||
      previous.root.accidental !== choice.root.accidental ||
      previous.quality !== choice.quality
    ) {
      starts.push({ noteIndex, chord: choice });
    }
  });
  const finalNote = notes.at(-1);
  if (finalNote === undefined) {
    return undefined;
  }
  const finalEnd = addExactTime(finalNote.start, finalNote.duration);
  const chords: TimedChord[] = [];
  const degrees: string[] = [];
  starts.forEach(({ noteIndex, chord }, index) => {
    const note = notes[noteIndex];
    const next = starts[index + 1];
    if (note === undefined) {
      return;
    }
    const end = next === undefined ? finalEnd : notes[next.noteIndex]?.start;
    if (end === undefined) {
      throw new ValidationError(
        'Invalid progression segment boundary',
        '$.melody',
      );
    }
    const duration = subtractExactTime(end, note.start);
    chords.push(
      Object.freeze({
        root: chord.root,
        quality: chord.quality,
        start: note.start,
        duration,
      }),
    );
    degrees.push(chord.degreeLabel);
  });
  const keyFit = roundScore(
    (key.evidenceScore / Math.max(1, notes.length)) * 0.25,
  );
  const melodyFit = state.melodyFit;
  const cadenceBonus = state.cadenceBonus;
  const changePenalty = state.changePenalty;
  const total = roundScore(melodyFit + keyFit + cadenceBonus + changePenalty);
  return Object.freeze({
    rank: 0,
    key: exposeKey(key),
    chords: Object.freeze(chords),
    degrees: Object.freeze(degrees),
    score: Object.freeze({
      melodyFit,
      keyFit,
      cadenceBonus,
      changePenalty,
      total,
    }),
  });
}

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function progressionSignature(candidate: ProgressionCandidate): string {
  return candidate.chords
    .map(
      ({ root, quality, start, duration }) =>
        `${root.letter}${root.accidental}:${quality}@${exactTimeToString(start)}+${exactTimeToString(duration)}`,
    )
    .join('|');
}

function compareCandidates(
  left: ProgressionCandidate,
  right: ProgressionCandidate,
): number {
  if (left.score.total !== right.score.total) {
    return right.score.total - left.score.total;
  }
  if (left.key.evidenceScore !== right.key.evidenceScore) {
    return right.key.evidenceScore - left.key.evidenceScore;
  }
  const leftChanges = left.chords.length;
  const rightChanges = right.chords.length;
  if (leftChanges !== rightChanges) {
    return leftChanges - rightChanges;
  }
  const leftSignature = progressionSignature(left);
  const rightSignature = progressionSignature(right);
  if (leftSignature !== rightSignature) {
    return leftSignature < rightSignature ? -1 : 1;
  }
  const tonicDifference =
    pitchClass(left.key.tonic) - pitchClass(right.key.tonic);
  if (tonicDifference !== 0) {
    return tonicDifference;
  }
  return left.key.mode === right.key.mode
    ? 0
    : left.key.mode === 'major'
      ? -1
      : 1;
}

function parseSearchInput(input: unknown): {
  readonly prepared: PreparedTonalInput;
  readonly options: ParsedOptions;
  readonly changePoints: ReadonlySet<number>;
  readonly pinned: ReadonlyMap<number, readonly PinnedHintAtNote[]>;
  readonly keyHintApplied: boolean;
} {
  const value = validateRecord(input, ['melody']);
  const prepared = prepareTonalInput(input);
  const options = parseOptions(value.options);
  const changePoints = parseHarmonicChangePoints(
    value.harmonicChangePoints,
    prepared,
  );
  const pinned = parsePinnedChords(value.pinnedChords, prepared);
  const combined = new Set(changePoints);
  for (const eventIndex of pinned.keys()) {
    combined.add(eventIndex);
  }
  if (combined.size > MAX_HARMONIC_CHANGE_POINTS) {
    throw new ValidationError(
      'Harmonic change points including pinned chords exceed 64 entries',
      '$.harmonicChangePoints',
    );
  }
  const firstNoteIndex = prepared.melody.findIndex(
    (event) => event.kind === 'note',
  );
  if (firstNoteIndex >= 0) {
    combined.add(firstNoteIndex);
  }
  return {
    prepared,
    options,
    changePoints: combined,
    pinned,
    keyHintApplied: Object.hasOwn(value, 'keyHint'),
  };
}

function pinnedKeyCompatible(
  key: TonalKey,
  pins: ReadonlyMap<number, readonly PinnedHintAtNote[]>,
): boolean {
  const vocabulary = buildDiatonicChords(key);
  for (const notePins of pins.values()) {
    if (!vocabulary.some((chord) => matchesPins(chord, notePins))) {
      return false;
    }
  }
  return true;
}

function searchKey(
  key: TonalKey,
  prepared: PreparedTonalInput,
  options: ParsedOptions,
  changePoints: ReadonlySet<number>,
  pinned: ReadonlyMap<number, readonly PinnedHintAtNote[]>,
  counters: { expandedStates: number; prunedStates: number },
): readonly SearchState[] {
  const vocabulary = buildDiatonicChords(key);
  const phraseEndings = prepared.phraseEndings;
  const notesByEvent = new Map<number, MelodyNote>();
  prepared.melody.forEach((event, eventIndex) => {
    if (event.kind === 'note') {
      notesByEvent.set(eventIndex, event);
    }
  });
  const noteEventIndices = [...notesByEvent.keys()];
  const keyFit = roundScore(
    (key.evidenceScore / Math.max(1, prepared.notes.length)) * 0.25,
  );
  let states: readonly SearchState[] = [
    {
      currentDegree: 0,
      previousDistinctDegree: undefined,
      path: undefined,
      melodyFit: 0,
      cadenceBonus: 0,
      changePenalty: 0,
      keyFit,
      changeCount: 0,
      tieOrder: 0,
    },
  ];
  let tieOrder = 0;
  for (let noteIndex = 0; noteIndex < noteEventIndices.length; noteIndex += 1) {
    const eventIndex = noteEventIndices[noteIndex];
    const note =
      eventIndex === undefined ? undefined : notesByEvent.get(eventIndex);
    if (eventIndex === undefined || note === undefined) {
      throw new ValidationError('Invalid melody note index', '$.melody');
    }
    const possibleChange = changePoints.has(eventIndex);
    const pins = pinned.get(eventIndex) ?? [];
    const expanded: SearchState[] = [];
    for (const state of states) {
      const degrees = possibleChange
        ? vocabulary
        : vocabulary.filter((chord) => chord.degree === state.currentDegree);
      for (const chord of degrees) {
        if (chord === undefined || !matchesPins(chord, pins)) {
          continue;
        }
        const pin = pins[0];
        const choice = Object.freeze({
          degree: chord.degree,
          degreeLabel: chord.degreeLabel,
          quality: chord.quality,
          root: pin?.root ?? chord.root,
        });
        const changed =
          state.currentDegree !== 0 && state.currentDegree !== chord.degree;
        const previousDistinctDegree = changed
          ? state.currentDegree
          : state.previousDistinctDegree;
        const motion = classifyMelodyMotion(prepared.melody, eventIndex);
        const noteFit = isChordTone(note, chord)
          ? 2
          : motion === 'passing-tone' || motion === 'neighbor-tone'
            ? 1
            : -2;
        const noteEnd = addExactTime(note.start, note.duration);
        const isPhraseEnding = phraseEndings.some(
          (ending) => compareExactTime(ending, noteEnd) === 0,
        );
        const cadenceBonus = isPhraseEnding
          ? (chord.degree === 1 ? 1 : 0) +
            (chord.degree === 1 && previousDistinctDegree === 5 ? 2 : 0)
          : 0;
        const path = Object.freeze({ prior: state.path, choice });
        expanded.push({
          currentDegree: chord.degree,
          previousDistinctDegree,
          path,
          melodyFit: state.melodyFit + noteFit,
          cadenceBonus: state.cadenceBonus + cadenceBonus,
          changePenalty: state.changePenalty - (changed ? 1 : 0),
          keyFit,
          changeCount: state.changeCount + (changed ? 1 : 0),
          tieOrder,
        });
        tieOrder += 1;
        counters.expandedStates += 1;
      }
    }
    if (expanded.length === 0) {
      return Object.freeze([]);
    }
    expanded.sort(compareStates);
    if (expanded.length > options.beamWidth) {
      counters.prunedStates += expanded.length - options.beamWidth;
    }
    states = Object.freeze(expanded.slice(0, options.beamWidth));
  }
  return states;
}

function analyzeKeyCandidatesFromPrepared(
  prepared: PreparedTonalInput,
): readonly KeyAnalysisCandidate[] {
  return Object.freeze(
    prepared.keys.map((key) =>
      Object.freeze({
        tonic: key.tonic,
        mode: key.mode,
        inScaleNoteCount: key.inScaleNoteCount,
        outOfScaleNoteCount: key.outOfScaleNoteCount,
        tonicPhraseEndingCount: key.tonicPhraseEndingCount,
        evidenceScore: key.evidenceScore,
      }),
    ),
  );
}

/** Generate bounded, ranked major/minor diatonic-triad progressions. */
export function generateProgressions(
  input: unknown,
): ProgressionGenerationResult {
  const { prepared, options, changePoints, pinned, keyHintApplied } =
    parseSearchInput(input);
  const keyCandidates = analyzeKeyCandidatesFromPrepared(prepared);
  const keysForSearch = prepared.keys
    .filter((key) => pinnedKeyCompatible(key, pinned))
    .slice(0, options.maxKeyCandidates);
  const counters = { expandedStates: 0, prunedStates: 0 };
  const candidates: ProgressionCandidate[] = [];
  for (const key of keysForSearch) {
    const states = searchKey(
      key,
      prepared,
      options,
      changePoints,
      pinned,
      counters,
    );
    for (const state of states) {
      const candidate = progressionFromState(key, prepared.notes, state);
      if (candidate !== undefined) {
        candidates.push(candidate);
      }
    }
  }
  candidates.sort(compareCandidates);
  const unique: ProgressionCandidate[] = [];
  const signatures = new Set<string>();
  for (const candidate of candidates) {
    const signature = progressionSignature(candidate);
    if (!signatures.has(signature)) {
      signatures.add(signature);
      unique.push(candidate);
      if (unique.length === options.maxCandidates) {
        break;
      }
    }
  }
  const ranked = Object.freeze(
    unique.map((candidate, index) =>
      Object.freeze({ ...candidate, rank: index + 1 }),
    ),
  );
  const search = Object.freeze({
    beamWidth: options.beamWidth,
    maxCandidates: options.maxCandidates,
    maxKeyCandidates: options.maxKeyCandidates,
    keysSearched: keysForSearch.length,
    expandedStates: counters.expandedStates,
    prunedStates: counters.prunedStates,
  });
  if (ranked.length === 0) {
    const diagnostic: UnsatisfiableDiagnostic = Object.freeze({
      code: 'UNSATISFIABLE_CONSTRAINTS',
      message:
        'No diatonic progression satisfies the key hint and pinned chord constraints',
      pinnedChordCount: [...pinned.values()].reduce(
        (count, pins) => count + pins.length,
        0,
      ),
      keyHintApplied,
    });
    return Object.freeze({
      status: 'unsatisfiable',
      melody: prepared.melody,
      keyCandidates,
      candidates: Object.freeze([]),
      diagnostics: Object.freeze([diagnostic]),
      search,
    });
  }
  return Object.freeze({
    status: 'success',
    melody: prepared.melody,
    keyCandidates,
    candidates: ranked,
    diagnostics: Object.freeze([]),
    search,
  });
}
