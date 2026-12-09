import { classifyMelodyMotion } from '../analysis/non-chord-tone.js';
import {
  analyzeModalCandidates,
  type ModalKeyCandidate,
} from '../analysis/modal-analysis.js';
import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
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
import { CHORD_INTERVALS, isChordQuality } from './chord.js';
import type { ChordQuality, TimedChord } from './chord.js';
import { spellChordTone } from './chord-spelling.js';
import {
  getHarmonicProfile,
  HARMONIC_WEIGHTS,
  parseHarmonicProfileName,
  type HarmonicProfile,
  type HarmonicProfileName,
} from '../profiles/harmonic-profiles.js';

/** Exact options for bounded styled search; omissions come from defaults. */
export interface StyledSearchOptions {
  readonly maxCandidates: number;
  readonly beamWidth: number;
  readonly maxKeyCandidates: number;
}

/** Decomposed score for one styled progression. */
export interface StyledScore {
  readonly melodyFit: number;
  readonly styleBonus: number;
  readonly changePenalty: number;
  readonly keyFit: number;
  readonly total: number;
}

/** A ranked styled progression with its modal interpretation. */
export interface StyledCandidate {
  readonly rank: number;
  readonly profile: HarmonicProfileName;
  readonly key: ModalKeyCandidate;
  readonly chords: readonly TimedChord[];
  readonly degrees: readonly string[];
  readonly score: StyledScore;
}

/** Stable search counters. */
export interface StyledSearchStats {
  readonly profile: HarmonicProfileName;
  readonly keysSearched: number;
  readonly beamWidth: number;
  readonly maxCandidates: number;
  readonly expandedStates: number;
  readonly prunedStates: number;
}

/** Structured explanation when no progression satisfies hard constraints. */
export interface StyledUnsatisfiableDiagnostic {
  readonly code: 'UNSATISFIABLE_CONSTRAINTS';
  readonly message: string;
  readonly pinnedChordCount: number;
  readonly keyHintApplied: boolean;
  readonly profile: HarmonicProfileName;
}

/** Successful styled generation result. */
export interface StyledSuccess {
  readonly status: 'success';
  readonly melody: readonly MelodyEvent[];
  readonly keyCandidates: readonly ModalKeyCandidate[];
  readonly candidates: readonly StyledCandidate[];
  readonly diagnostics: readonly StyledUnsatisfiableDiagnostic[];
  readonly search: StyledSearchStats;
}

/** Structured failure result. */
export interface StyledUnsatisfiable {
  readonly status: 'unsatisfiable';
  readonly melody: readonly MelodyEvent[];
  readonly keyCandidates: readonly ModalKeyCandidate[];
  readonly candidates: readonly StyledCandidate[];
  readonly diagnostics: readonly StyledUnsatisfiableDiagnostic[];
  readonly search: StyledSearchStats;
}

/** Result of bounded, profile-driven progression generation. */
export type StyledProgressionResult = StyledSuccess | StyledUnsatisfiable;

interface StyledChord {
  readonly id: string;
  readonly degreeIndex: number;
  readonly degreeLabel: string;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
}

interface PinnedAtNote {
  readonly eventIndex: number;
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
}

interface StyledPath {
  readonly prior: StyledPath | undefined;
  readonly choice: StyledChord;
}

interface StyledState {
  readonly currentId: string;
  readonly currentDegreeIndex: number;
  readonly previousDistinctIndex: number | undefined;
  readonly path: StyledPath | undefined;
  readonly melodyFit: number;
  readonly styleBonus: number;
  readonly changePenalty: number;
  readonly keyFit: number;
  readonly changeCount: number;
  readonly tie: number;
}

const MAX_MELODY_EVENTS = 256;
const MAX_CHANGE_POINTS = 64;
const MAX_PINS = 64;
const MAX_BEAM_WIDTH = 64;
const MAX_KEY_CANDIDATES = 24;
const MAX_CANDIDATES = 20;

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

function parseOptions(input: unknown): StyledSearchOptions {
  const value =
    input === undefined ? undefined : validateRecord(input, [], '$.options');
  return Object.freeze({
    maxCandidates: parseBoundedInteger(
      value?.maxCandidates,
      5,
      1,
      MAX_CANDIDATES,
      'maxCandidates',
    ),
    beamWidth: parseBoundedInteger(
      value?.beamWidth,
      32,
      1,
      MAX_BEAM_WIDTH,
      'beamWidth',
    ),
    maxKeyCandidates: parseBoundedInteger(
      value?.maxKeyCandidates,
      6,
      1,
      MAX_KEY_CANDIDATES,
      'maxKeyCandidates',
    ),
  });
}

function parseChangePoints(
  input: unknown,
  notes: readonly MelodyNote[],
  melody: readonly MelodyEvent[],
): Set<number> {
  const first = notes[0];
  if (first === undefined) {
    throw new ValidationError(
      'Melody must include a sounding note',
      '$.melody',
    );
  }
  const points = new Set<number>([0]);
  if (input === undefined) {
    notes.forEach((note, index) => {
      if (
        index > 0 &&
        classifyMelodyMotion(melody, noteIndexForEvent(melody, note)) ===
          undefined
      ) {
        points.add(index);
      }
    });
  } else {
    if (!Array.isArray(input) || input.length > MAX_CHANGE_POINTS) {
      throw new ValidationError(
        `Harmonic change points must be an array of at most ${MAX_CHANGE_POINTS} entries`,
        '$.harmonicChangePoints',
      );
    }
    let previous: ExactTime | undefined;
    input.forEach((raw, index) => {
      const at = parseExactTime(raw, `$.harmonicChangePoints[${index}]`);
      if (previous !== undefined && compareExactTime(at, previous) <= 0) {
        throw new ValidationError(
          'Harmonic change points must be strictly increasing',
          `$.harmonicChangePoints[${index}]`,
        );
      }
      const noteIndex = notes.findIndex(
        (note) => compareExactTime(note.start, at) === 0,
      );
      if (noteIndex < 0) {
        throw new ValidationError(
          'Harmonic change point must match a sounding note onset',
          `$.harmonicChangePoints[${index}]`,
        );
      }
      points.add(noteIndex);
      previous = at;
    });
  }
  if (points.size > MAX_CHANGE_POINTS) {
    throw new ValidationError(
      'Harmonic change points exceed 64 entries',
      '$.harmonicChangePoints',
    );
  }
  return points;
}

function noteIndexForEvent(
  melody: readonly MelodyEvent[],
  note: MelodyNote,
): number {
  const index = melody.indexOf(note);
  if (index < 0) {
    throw new ValidationError('Invalid melody note', '$.melody');
  }
  return index;
}

function parsePins(
  input: unknown,
  notes: readonly { readonly start: ExactTime }[],
): ReadonlyMap<number, readonly PinnedAtNote[]> {
  if (input === undefined) {
    return new Map();
  }
  if (!Array.isArray(input) || input.length > MAX_PINS) {
    throw new ValidationError(
      `Pinned chords must be an array of at most ${MAX_PINS} entries`,
      '$.pinnedChords',
    );
  }
  const grouped = new Map<number, PinnedAtNote[]>();
  input.forEach((raw, index) => {
    const value = validateRecord(
      raw,
      ['at', 'root', 'quality'],
      `$.pinnedChords[${index}]`,
    );
    const at = parseExactTime(value.at, `$.pinnedChords[${index}].at`);
    const noteIndex = notes.findIndex(
      (note) => compareExactTime(note.start, at) === 0,
    );
    if (noteIndex < 0) {
      throw new ValidationError(
        'Pinned chord onset must match a sounding note onset',
        `$.pinnedChords[${index}].at`,
      );
    }
    let root: SpelledPitch;
    try {
      root = createSpelledPitch(value.root);
    } catch (error) {
      if (error instanceof ValidationError) {
        throw new ValidationError(
          error.message,
          `$.pinnedChords[${index}].root`,
        );
      }
      throw error;
    }
    if (!isChordQuality(value.quality)) {
      throw new ValidationError(
        'Unsupported pinned chord quality',
        `$.pinnedChords[${index}].quality`,
      );
    }
    const list = grouped.get(noteIndex) ?? [];
    list.push(
      Object.freeze({ eventIndex: noteIndex, root, quality: value.quality }),
    );
    grouped.set(noteIndex, list);
  });
  return new Map(
    [...grouped.entries()].map(([index, pins]) => [index, Object.freeze(pins)]),
  );
}

function qualityFromIntervals(third: number, fifth: number): ChordQuality {
  if (third === 4 && fifth === 8) {
    return 'augmented';
  }
  if (third === 3 && fifth === 6) {
    return 'diminished';
  }
  return third === 4 ? 'major' : 'minor';
}

function seventhQuality(quality: ChordQuality, seventh: number): ChordQuality {
  if (quality === 'diminished') {
    return seventh === 9 ? 'diminished-seventh' : 'half-diminished-seventh';
  }
  if (quality === 'major') {
    return seventh === 11 ? 'major-seventh' : 'dominant-seventh';
  }
  return 'minor-seventh';
}

function degreeLabel(index: number, quality: ChordQuality): string {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const base = numerals[index] ?? 'I';
  const minor = quality.includes('minor') || quality === 'diminished';
  const label = minor ? base.toLowerCase() : base;
  if (quality === 'diminished' || quality === 'half-diminished-seventh') {
    return `${label}°`;
  }
  return quality.endsWith('seventh') ? `${label}7` : label;
}

function buildVocabulary(
  key: ModalKeyCandidate,
  profile: HarmonicProfile,
): readonly StyledChord[] {
  const scale = key.scale;
  const vocabulary: StyledChord[] = [];
  for (let index = 0; index < scale.length; index += 1) {
    const root = scale[index];
    const third = scale[(index + 2) % scale.length];
    const fifth = scale[(index + 4) % scale.length];
    if (root === undefined || third === undefined || fifth === undefined) {
      throw new ValidationError('Invalid modal scale', '$.keyHint');
    }
    let effectiveRoot = root;
    let quality = qualityFromIntervals(
      (pitchClass(third) - pitchClass(root) + 12) % 12,
      (pitchClass(fifth) - pitchClass(root) + 12) % 12,
    );
    if (
      profile.raiseMinorLeadingTone &&
      (key.mode === 'aeolian' || key.mode === 'harmonic-minor') &&
      index === 4
    ) {
      effectiveRoot = root;
      quality = 'major';
    }
    const seventh = scale[(index + 6) % scale.length];
    const finalQuality =
      profile.useSevenths && seventh !== undefined
        ? seventhQuality(
            quality,
            (pitchClass(seventh) - pitchClass(effectiveRoot) + 12) % 12,
          )
        : quality;
    vocabulary.push(
      Object.freeze({
        id: `${index}:${finalQuality}`,
        degreeIndex: index,
        degreeLabel: degreeLabel(index, finalQuality),
        root: effectiveRoot,
        quality: finalQuality,
      }),
    );
    if (profile.useSecondaryDominants && index !== 0) {
      const dominantRoot = spellChordTone(effectiveRoot, 7);
      vocabulary.push(
        Object.freeze({
          id: `secondary:${index}`,
          degreeIndex: index,
          degreeLabel: `V/${degreeLabel(index, finalQuality)}`,
          root: dominantRoot,
          quality: profile.useSevenths ? 'dominant-seventh' : 'major',
        }),
      );
    }
  }
  return Object.freeze(vocabulary);
}

function matchesPins(
  chord: StyledChord,
  pins: readonly PinnedAtNote[],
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

function fitsPins(
  key: ModalKeyCandidate,
  pins: ReadonlyMap<number, readonly PinnedAtNote[]>,
  profile: HarmonicProfile,
): boolean {
  const vocabulary = buildVocabulary(key, profile);
  for (const pinned of pins.values()) {
    if (!vocabulary.some((chord) => matchesPins(chord, pinned))) {
      return false;
    }
  }
  return true;
}

function isChordTone(note: MelodyNote, chord: StyledChord): boolean {
  const interval = (pitchClass(note.pitch) - pitchClass(chord.root) + 12) % 12;
  return CHORD_INTERVALS[chord.quality].includes(interval);
}

function pathChoices(path: StyledPath | undefined): readonly StyledChord[] {
  const choices: StyledChord[] = [];
  let cursor = path;
  while (cursor !== undefined) {
    choices.push(cursor.choice);
    cursor = cursor.prior;
  }
  choices.reverse();
  return choices;
}

function compareStates(left: StyledState, right: StyledState): number {
  const leftTotal =
    left.melodyFit + left.styleBonus + left.changePenalty + left.keyFit;
  const rightTotal =
    right.melodyFit + right.styleBonus + right.changePenalty + right.keyFit;
  if (leftTotal !== rightTotal) {
    return rightTotal - leftTotal;
  }
  if (left.changeCount !== right.changeCount) {
    return left.changeCount - right.changeCount;
  }
  return left.tie - right.tie;
}

function sliceSignature(chords: readonly TimedChord[]): string {
  return chords
    .map(
      ({ root, quality, start, duration }) =>
        `${root.letter}${root.accidental}:${quality}@${exactTimeToString(start)}+${exactTimeToString(duration)}`,
    )
    .join('|');
}

function toCandidate(
  key: ModalKeyCandidate,
  profile: HarmonicProfile,
  notes: readonly MelodyNote[],
  state: StyledState,
): StyledCandidate | undefined {
  const choices = pathChoices(state.path);
  if (choices.length !== notes.length || choices.length === 0) {
    return undefined;
  }
  const starts: { readonly noteIndex: number; readonly chord: StyledChord }[] =
    [];
  choices.forEach((choice, noteIndex) => {
    const previous = starts.at(-1)?.chord;
    if (previous === undefined || previous.id !== choice.id) {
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
      throw new ValidationError('Invalid progression boundary', '$.melody');
    }
    chords.push(
      Object.freeze({
        root: chord.root,
        quality: chord.quality,
        start: note.start,
        duration: subtractExactTime(end, note.start),
      }),
    );
    degrees.push(chord.degreeLabel);
  });
  const keyFit = roundScore(
    (key.evidenceScore / Math.max(1, notes.length)) * 0.25,
  );
  const styleBonus = Math.min(
    HARMONIC_WEIGHTS.maxStyleBonus,
    roundScore(state.styleBonus),
  );
  return Object.freeze({
    rank: 0,
    profile: profile.name,
    key,
    chords: Object.freeze(chords),
    degrees: Object.freeze(degrees),
    score: Object.freeze({
      melodyFit: state.melodyFit,
      styleBonus,
      changePenalty: state.changePenalty,
      keyFit,
      total: roundScore(
        state.melodyFit + styleBonus + state.changePenalty + keyFit,
      ),
    }),
  });
}

function searchKey(
  key: ModalKeyCandidate,
  profile: HarmonicProfile,
  notes: readonly MelodyNote[],
  options: StyledSearchOptions,
  changePoints: ReadonlySet<number>,
  pins: ReadonlyMap<number, readonly PinnedAtNote[]>,
  phraseEndings: readonly ExactTime[],
  counters: { expandedStates: number; prunedStates: number },
): readonly StyledState[] {
  const vocabulary = buildVocabulary(key, profile);
  const tonicPitchClass = pitchClass(key.tonic);
  let states: readonly StyledState[] = [
    Object.freeze({
      currentId: '',
      currentDegreeIndex: -1,
      previousDistinctIndex: undefined,
      path: undefined,
      melodyFit: 0,
      styleBonus: 0,
      changePenalty: 0,
      keyFit: 0,
      changeCount: 0,
      tie: 0,
    }),
  ];
  let tie = 1;

  notes.forEach((note, noteIndex) => {
    const pinned = pins.get(noteIndex) ?? [];
    const expanded: StyledState[] = [];
    for (const state of states) {
      const available = changePoints.has(noteIndex)
        ? vocabulary
        : vocabulary.filter((chord) => chord.id === state.currentId);
      for (const chord of available) {
        if (!matchesPins(chord, pinned)) {
          continue;
        }
        const changed = state.currentId !== '' && state.currentId !== chord.id;
        const previousDistinctIndex = changed
          ? state.currentDegreeIndex
          : state.previousDistinctIndex;
        const motion = classifyMelodyMotion(
          notes as readonly MelodyEvent[],
          noteIndex,
        );
        const noteFit = isChordTone(note, chord)
          ? 2
          : motion === 'passing-tone' || motion === 'neighbor-tone'
            ? 1
            : -2;
        const noteEnd = addExactTime(note.start, note.duration);
        const isPhraseEnding = phraseEndings.some(
          (ending) => compareExactTime(ending, noteEnd) === 0,
        );
        const rootClass = pitchClass(chord.root);
        let bonus = 0;
        if (isPhraseEnding) {
          if (profile.modalFinalisBonus > 0 && rootClass === tonicPitchClass) {
            bonus += profile.modalFinalisBonus;
          }
          if (profile.cadenceBonus > 0 && rootClass === tonicPitchClass) {
            bonus += profile.cadenceBonus;
            if (previousDistinctIndex === 4) {
              bonus += profile.cadenceBonus * 2;
            }
          }
        }
        if (
          profile.loopBonus > 0 &&
          HARMONIC_WEIGHTS.loopPattern[state.changeCount % 4] ===
            chord.degreeIndex
        ) {
          bonus += profile.loopBonus;
        }
        expanded.push(
          Object.freeze({
            currentId: chord.id,
            currentDegreeIndex: chord.degreeIndex,
            previousDistinctIndex,
            path: Object.freeze({ prior: state.path, choice: chord }),
            melodyFit: state.melodyFit + noteFit,
            styleBonus: Math.min(
              HARMONIC_WEIGHTS.maxStyleBonus,
              state.styleBonus + bonus,
            ),
            changePenalty: state.changePenalty - (changed ? 1 : 0),
            keyFit: state.keyFit,
            changeCount: state.changeCount + (changed ? 1 : 0),
            tie,
          }),
        );
        tie += 1;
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
  });
  return states;
}

function compareCandidates(
  left: StyledCandidate,
  right: StyledCandidate,
): number {
  if (left.score.total !== right.score.total) {
    return right.score.total - left.score.total;
  }
  if (left.key.evidenceScore !== right.key.evidenceScore) {
    return right.key.evidenceScore - left.key.evidenceScore;
  }
  if (left.chords.length !== right.chords.length) {
    return left.chords.length - right.chords.length;
  }
  const leftSignature = sliceSignature(left.chords);
  const rightSignature = sliceSignature(right.chords);
  if (leftSignature !== rightSignature) {
    return leftSignature < rightSignature ? -1 : 1;
  }
  return left.key.mode.localeCompare(right.key.mode);
}

/** Generate bounded, ranked progressions using a modal or expanded harmonic style. */
export function generateStyledProgressions(
  input: unknown,
): StyledProgressionResult {
  const value = validateRecord(input, ['melody']);
  if (Array.isArray(value.melody) && value.melody.length > MAX_MELODY_EVENTS) {
    throw new ValidationError(
      'Styled search is limited to 256 melody events',
      '$.melody',
    );
  }
  const profileName = parseHarmonicProfileName(value.profile);
  const profile = getHarmonicProfile(profileName);
  const options = parseOptions(value.options);
  const keyHintApplied = value.keyHint !== undefined;
  const analysis = analyzeModalCandidates({
    melody: value.melody,
    phraseEndings: value.phraseEndings,
    keyHint: value.keyHint,
  });
  const melody = validateMelody(value.melody);
  const notes = melody.filter(
    (event): event is MelodyNote => event.kind === 'note',
  );
  const changePoints = parseChangePoints(
    value.harmonicChangePoints,
    notes,
    melody,
  );
  const pins = parsePins(value.pinnedChords, notes);
  for (const noteIndex of pins.keys()) {
    changePoints.add(noteIndex);
  }
  const phraseEndings =
    value.phraseEndings === undefined
      ? (() => {
          const final = notes.at(-1);
          return final === undefined
            ? []
            : [addExactTime(final.start, final.duration)];
        })()
      : (value.phraseEndings as unknown[]).map((raw) =>
          parseExactTime(raw, '$.phraseEndings'),
        );
  const keys = analysis
    .filter((key) => fitsPins(key, pins, profile))
    .slice(0, options.maxKeyCandidates);
  const counters = { expandedStates: 0, prunedStates: 0 };
  const candidates: StyledCandidate[] = [];
  for (const key of keys) {
    const keyFit = roundScore(
      (key.evidenceScore / Math.max(1, notes.length)) * 0.25,
    );
    const states = searchKey(
      key,
      profile,
      notes,
      options,
      changePoints,
      pins,
      phraseEndings,
      counters,
    ).map((state) => Object.freeze({ ...state, keyFit }));
    for (const state of states) {
      const candidate = toCandidate(key, profile, notes, state);
      if (candidate !== undefined) {
        candidates.push(candidate);
      }
    }
  }
  candidates.sort(compareCandidates);
  const unique: StyledCandidate[] = [];
  const signatures = new Set<string>();
  for (const candidate of candidates) {
    const signature = `${candidate.key.mode}:${candidate.key.tonic.letter}${candidate.key.tonic.accidental}:${sliceSignature(candidate.chords)}`;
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
    profile: profileName,
    keysSearched: keys.length,
    beamWidth: options.beamWidth,
    maxCandidates: options.maxCandidates,
    expandedStates: counters.expandedStates,
    prunedStates: counters.prunedStates,
  });
  if (ranked.length === 0) {
    const diagnostic: StyledUnsatisfiableDiagnostic = Object.freeze({
      code: 'UNSATISFIABLE_CONSTRAINTS',
      message:
        'No modal progression satisfies the key hint and pinned chord constraints',
      pinnedChordCount: [...pins.values()].reduce(
        (sum, list) => sum + list.length,
        0,
      ),
      keyHintApplied,
      profile: profileName,
    });
    return Object.freeze({
      status: 'unsatisfiable',
      melody,
      keyCandidates: analysis,
      candidates: Object.freeze([]),
      diagnostics: Object.freeze([diagnostic]),
      search,
    });
  }
  return Object.freeze({
    status: 'success',
    melody: notes as readonly MelodyEvent[],
    keyCandidates: analysis,
    candidates: ranked,
    diagnostics: Object.freeze([]),
    search,
  });
}
