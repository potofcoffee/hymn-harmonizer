import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyEvent, MelodyNote } from '../core/melody.js';
import { createSpelledPitch, pitchClass } from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import {
  addExactTime,
  compareExactTime,
  parseExactTime,
} from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';

/** The two tonal modes considered by M2. */
export type TonalMode = 'major' | 'minor';

/** Optional hard key restriction supplied by the caller. */
export interface TonalKeyHint {
  readonly tonic: SpelledPitch;
  readonly mode: TonalMode;
}

/** Explainable key evidence; `evidenceScore` is not a probability. */
export interface KeyAnalysisCandidate {
  readonly tonic: SpelledPitch;
  readonly mode: TonalMode;
  readonly inScaleNoteCount: number;
  readonly outOfScaleNoteCount: number;
  readonly tonicPhraseEndingCount: number;
  readonly evidenceScore: number;
}

/** Key hypothesis plus the spelled scale and accepted sounding pitch classes. */
export interface TonalKey extends KeyAnalysisCandidate {
  readonly scale: readonly SpelledPitch[];
  readonly acceptedPitchClasses: readonly number[];
}

/** Shared normalized melody and phrase data used by M2 analysis and search. */
export interface PreparedTonalInput {
  readonly melody: readonly MelodyEvent[];
  readonly notes: readonly MelodyNote[];
  readonly phraseEndings: readonly ExactTime[];
  readonly keys: readonly TonalKey[];
}

const MAX_MELODY_EVENTS = 256;
const MAX_PHRASE_ENDINGS = 64;
const LETTERS: readonly PitchLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11] as const;
const MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10] as const;
const CANONICAL_TONICS: readonly {
  readonly letter: PitchLetter;
  readonly accidental: number;
}[] = [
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
];
const NATURAL_PITCH_CLASSES: Readonly<Record<PitchLetter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function exactTimeEqual(left: ExactTime, right: ExactTime): boolean {
  return compareExactTime(left, right) === 0;
}

function getNotes(melody: readonly MelodyEvent[]): readonly MelodyNote[] {
  return melody.filter((event): event is MelodyNote => event.kind === 'note');
}

function parseMode(value: unknown, path: string): TonalMode {
  if (value !== 'major' && value !== 'minor') {
    throw new ValidationError('Mode must be major or minor', path);
  }
  return value;
}

function parseKeyHint(input: unknown): TonalKeyHint {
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
  const mode = parseMode(value.mode, '$.keyHint.mode');
  return Object.freeze({ tonic, mode });
}

function parsePhraseEndings(
  input: unknown,
  notes: readonly MelodyNote[],
): readonly ExactTime[] {
  if (input === undefined) {
    const finalNote = notes.at(-1);
    if (finalNote === undefined) {
      throw new ValidationError(
        'Melody must include a sounding note',
        '$.melody',
      );
    }
    return Object.freeze([addExactTime(finalNote.start, finalNote.duration)]);
  }
  if (!Array.isArray(input)) {
    throw new ValidationError(
      'Phrase endings must be an array',
      '$.phraseEndings',
    );
  }
  if (input.length > MAX_PHRASE_ENDINGS) {
    throw new ValidationError(
      'Phrase endings exceed 64 entries',
      '$.phraseEndings',
    );
  }
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Phrase endings may not be missing',
        `$.phraseEndings[${index}]`,
      );
    }
  }

  const endings: ExactTime[] = [];
  input.forEach((value: unknown, index: number) => {
    const ending = parseExactTime(value, `$.phraseEndings[${index}]`);
    const hasMatchingNoteEnd = notes.some((note) =>
      exactTimeEqual(addExactTime(note.start, note.duration), ending),
    );
    if (!hasMatchingNoteEnd) {
      throw new ValidationError(
        'Phrase ending must match a sounding note end',
        `$.phraseEndings[${index}]`,
      );
    }
    const previous = endings.at(-1);
    if (previous !== undefined && compareExactTime(ending, previous) <= 0) {
      throw new ValidationError(
        'Phrase endings must be strictly increasing',
        `$.phraseEndings[${index}]`,
      );
    }
    endings.push(ending);
  });
  return Object.freeze(endings);
}

function createScale(
  tonic: SpelledPitch,
  mode: TonalMode,
): readonly SpelledPitch[] {
  const intervals = mode === 'major' ? MAJOR_INTERVALS : MINOR_INTERVALS;
  const tonicLetterIndex = LETTERS.indexOf(tonic.letter);
  const tonicClass = pitchClass(tonic);
  return Object.freeze(
    intervals.map((interval, degree) => {
      const absoluteLetterIndex = tonicLetterIndex + degree;
      const letter = LETTERS[absoluteLetterIndex % LETTERS.length];
      if (letter === undefined) {
        throw new ValidationError(
          'Unable to spell key scale',
          '$.keyHint.tonic',
        );
      }
      const targetClass = (tonicClass + interval) % 12;
      const accidental = [-2, -1, 0, 1, 2].find(
        (alteration) =>
          (NATURAL_PITCH_CLASSES[letter] + alteration + 12) % 12 ===
          targetClass,
      );
      if (accidental === undefined) {
        throw new ValidationError(
          'Key requires accidentals beyond the supported double accidental range',
          '$.keyHint.tonic',
        );
      }
      return createSpelledPitch({
        letter,
        accidental,
        octave: tonic.octave + Math.floor(absoluteLetterIndex / LETTERS.length),
      });
    }),
  );
}

function createKey(tonic: SpelledPitch, mode: TonalMode): TonalKey {
  const scale = createScale(tonic, mode);
  const acceptedPitchClasses = scale.map(pitchClass);
  if (mode === 'minor') {
    const leadingTone = scale[6];
    if (leadingTone !== undefined) {
      acceptedPitchClasses.push((pitchClass(leadingTone) + 1) % 12);
    }
  }
  return {
    tonic,
    mode,
    scale,
    acceptedPitchClasses: Object.freeze(acceptedPitchClasses),
    inScaleNoteCount: 0,
    outOfScaleNoteCount: 0,
    tonicPhraseEndingCount: 0,
    evidenceScore: 0,
  };
}

function scoreKey(
  key: TonalKey,
  notes: readonly MelodyNote[],
  phraseEndings: readonly ExactTime[],
): TonalKey {
  const inScaleNoteCount = notes.filter((note) =>
    key.acceptedPitchClasses.includes(pitchClass(note.pitch)),
  ).length;
  const outOfScaleNoteCount = notes.length - inScaleNoteCount;
  const tonicPhraseEndingCount = phraseEndings.filter((ending) =>
    notes.some(
      (note) =>
        exactTimeEqual(addExactTime(note.start, note.duration), ending) &&
        pitchClass(note.pitch) === pitchClass(key.tonic),
    ),
  ).length;
  return Object.freeze({
    ...key,
    inScaleNoteCount,
    outOfScaleNoteCount,
    tonicPhraseEndingCount,
    evidenceScore:
      inScaleNoteCount * 2 -
      outOfScaleNoteCount * 2 +
      tonicPhraseEndingCount * 3,
  });
}

function compareKeys(left: TonalKey, right: TonalKey): number {
  if (left.evidenceScore !== right.evidenceScore) {
    return right.evidenceScore - left.evidenceScore;
  }
  const pitchClassOrder = pitchClass(left.tonic) - pitchClass(right.tonic);
  if (pitchClassOrder !== 0) {
    return pitchClassOrder;
  }
  if (left.mode !== right.mode) {
    return left.mode === 'major' ? -1 : 1;
  }
  if (left.tonic.letter !== right.tonic.letter) {
    return left.tonic.letter < right.tonic.letter ? -1 : 1;
  }
  return left.tonic.accidental - right.tonic.accidental;
}

/** Validate and rank major/minor tonal interpretations without claiming certainty. */
export function prepareTonalInput(input: unknown): PreparedTonalInput {
  const value = validateRecord(input, ['melody']);
  if (Array.isArray(value.melody) && value.melody.length > MAX_MELODY_EVENTS) {
    throw new ValidationError(
      'Key analysis is limited to 256 melody events',
      '$.melody',
    );
  }
  const melody = validateMelody(value.melody);
  const notes = getNotes(melody);
  const phraseEndings = parsePhraseEndings(value.phraseEndings, notes);
  const keyHint = Object.hasOwn(value, 'keyHint')
    ? parseKeyHint(value.keyHint)
    : undefined;
  const baseKeys: readonly TonalKey[] =
    keyHint === undefined
      ? CANONICAL_TONICS.flatMap(({ letter, accidental }) => {
          const tonic = createSpelledPitch({ letter, accidental, octave: 4 });
          return [createKey(tonic, 'major'), createKey(tonic, 'minor')];
        })
      : [createKey(keyHint.tonic, keyHint.mode)];
  const keys = baseKeys
    .map((key) => scoreKey(key, notes, phraseEndings))
    .sort(compareKeys);
  return Object.freeze({
    melody,
    notes,
    phraseEndings,
    keys: Object.freeze(keys),
  });
}

/** Rank major/minor key candidates by note-set and phrase-ending evidence. */
export function analyzeKeyCandidates(
  input: unknown,
): readonly KeyAnalysisCandidate[] {
  return Object.freeze(
    prepareTonalInput(input).keys.map(
      ({
        tonic,
        mode,
        inScaleNoteCount,
        outOfScaleNoteCount,
        tonicPhraseEndingCount,
        evidenceScore,
      }) =>
        Object.freeze({
          tonic,
          mode,
          inScaleNoteCount,
          outOfScaleNoteCount,
          tonicPhraseEndingCount,
          evidenceScore,
        }),
    ),
  );
}
