import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyNote } from '../core/melody.js';
import {
  NATURAL_SEMITONES,
  createSpelledPitch,
  pitchClass,
} from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import {
  addExactTime,
  compareExactTime,
  parseExactTime,
} from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';

/** Eight spellable scale families: seven church modes plus harmonic minor. */
export type ModalMode =
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'harmonic-minor';

/** A hard restriction to one spelled tonic and modal scale. */
export interface ModalKeyHint {
  readonly tonic: SpelledPitch;
  readonly mode: ModalMode;
}

/** Raw, inspectable evidence for one modal interpretation; not a probability. */
export interface ModalKeyCandidate {
  readonly tonic: SpelledPitch;
  readonly mode: ModalMode;
  readonly scale: readonly SpelledPitch[];
  readonly inScaleNoteCount: number;
  readonly outOfScaleNoteCount: number;
  readonly tonicPhraseEndingCount: number;
  readonly characteristicToneCount: number;
  readonly evidenceScore: number;
}

const MAX_MELODY_EVENTS = 256;
const MAX_PHRASE_ENDINGS = 64;
const LETTERS: readonly PitchLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const MODES: readonly ModalMode[] = [
  'ionian',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'aeolian',
  'locrian',
  'harmonic-minor',
];
const MODE_INTERVALS: Readonly<Record<ModalMode, readonly number[]>> =
  Object.freeze({
    ionian: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    locrian: [0, 1, 3, 5, 6, 8, 10],
    'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
  });
const CHARACTERISTIC_DEGREES: Readonly<Record<ModalMode, readonly number[]>> =
  Object.freeze({
    ionian: [],
    dorian: [5],
    phrygian: [1],
    lydian: [3],
    mixolydian: [6],
    aeolian: [],
    locrian: [1, 4],
    'harmonic-minor': [6],
  });
const CANONICAL_TONICS: readonly {
  readonly letter: PitchLetter;
  readonly accidental: -1 | 0 | 1;
}[] = Object.freeze([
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
]);

function parseMode(value: unknown): ModalMode {
  if (typeof value !== 'string' || !MODES.includes(value as ModalMode)) {
    throw new ValidationError('Unsupported modal mode', '$.keyHint.mode');
  }
  return value as ModalMode;
}

function parseKeyHint(input: unknown): ModalKeyHint {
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
  return Object.freeze({ tonic, mode: parseMode(value.mode) });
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
  if (!Array.isArray(input) || input.length > MAX_PHRASE_ENDINGS) {
    throw new ValidationError(
      `Phrase endings must be an array of at most ${MAX_PHRASE_ENDINGS} entries`,
      '$.phraseEndings',
    );
  }
  return Object.freeze(
    input.map((raw, index) => {
      const ending = parseExactTime(raw, `$.phraseEndings[${index}]`);
      const matches = notes.some(
        (note) =>
          compareExactTime(addExactTime(note.start, note.duration), ending) ===
          0,
      );
      if (!matches) {
        throw new ValidationError(
          'Phrase ending must match a sounding note end',
          `$.phraseEndings[${index}]`,
        );
      }
      return ending;
    }),
  );
}

/** Spell a modal scale with diatonic letters and correct accidentals. */
export function spellModalScale(
  tonic: SpelledPitch,
  mode: ModalMode,
): readonly SpelledPitch[] {
  const intervals = MODE_INTERVALS[mode];
  const tonicLetterIndex = LETTERS.indexOf(tonic.letter);
  const tonicPitchClass = pitchClass(tonic);
  return Object.freeze(
    intervals.map((interval, degree) => {
      const absoluteLetterIndex = tonicLetterIndex + degree;
      const letter = LETTERS[absoluteLetterIndex % LETTERS.length];
      if (letter === undefined) {
        throw new ValidationError('Unable to spell modal scale', '$.keyHint');
      }
      const targetClass = (tonicPitchClass + interval) % 12;
      const accidental = [-2, -1, 0, 1, 2].find(
        (value) =>
          (NATURAL_SEMITONES[letter] + value + 12) % 12 === targetClass,
      );
      if (accidental === undefined) {
        throw new ValidationError(
          'Modal scale requires an accidental beyond double sharps or flats',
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

function scoreCandidate(
  tonic: SpelledPitch,
  mode: ModalMode,
  notes: readonly MelodyNote[],
  phraseEndings: readonly ExactTime[],
): ModalKeyCandidate {
  const scale = spellModalScale(tonic, mode);
  const accepted = new Set(scale.map(pitchClass));
  const characteristic = new Set(
    CHARACTERISTIC_DEGREES[mode].map((degree) => {
      const pitch = scale[degree];
      return pitch === undefined ? -1 : pitchClass(pitch);
    }),
  );
  const inScaleNoteCount = notes.filter((note) =>
    accepted.has(pitchClass(note.pitch)),
  ).length;
  const outOfScaleNoteCount = notes.length - inScaleNoteCount;
  const tonicPhraseEndingCount = phraseEndings.filter((ending) =>
    notes.some(
      (note) =>
        compareExactTime(addExactTime(note.start, note.duration), ending) ===
          0 && pitchClass(note.pitch) === pitchClass(tonic),
    ),
  ).length;
  const characteristicToneCount = notes.filter((note) =>
    characteristic.has(pitchClass(note.pitch)),
  ).length;
  return Object.freeze({
    tonic,
    mode,
    scale,
    inScaleNoteCount,
    outOfScaleNoteCount,
    tonicPhraseEndingCount,
    characteristicToneCount,
    evidenceScore:
      inScaleNoteCount * 2 -
      outOfScaleNoteCount * 2 +
      tonicPhraseEndingCount * 3 +
      characteristicToneCount,
  });
}

function compareCandidates(
  left: ModalKeyCandidate,
  right: ModalKeyCandidate,
): number {
  if (left.evidenceScore !== right.evidenceScore) {
    return right.evidenceScore - left.evidenceScore;
  }
  const tonicOrder =
    pitchClass(left.tonic) - pitchClass(right.tonic) ||
    left.tonic.letter.localeCompare(right.tonic.letter) ||
    left.tonic.accidental - right.tonic.accidental;
  if (tonicOrder !== 0) {
    return tonicOrder;
  }
  return MODES.indexOf(left.mode) - MODES.indexOf(right.mode);
}

/** Validate a melody and rank spelled modal key hypotheses (raw evidence only). */
export function analyzeModalCandidates(
  input: unknown,
): readonly ModalKeyCandidate[] {
  const value = validateRecord(input, ['melody']);
  if (Array.isArray(value.melody) && value.melody.length > MAX_MELODY_EVENTS) {
    throw new ValidationError(
      'Modal analysis is limited to 256 melody events',
      '$.melody',
    );
  }
  const melody = validateMelody(value.melody);
  const notes = melody.filter(
    (event): event is MelodyNote => event.kind === 'note',
  );
  const phraseEndings = parsePhraseEndings(value.phraseEndings, notes);
  const hint =
    value.keyHint === undefined ? undefined : parseKeyHint(value.keyHint);
  const candidates =
    hint === undefined
      ? CANONICAL_TONICS.flatMap(({ letter, accidental }) =>
          MODES.map((mode) =>
            scoreCandidate(
              createSpelledPitch({ letter, accidental, octave: 4 }),
              mode,
              notes,
              phraseEndings,
            ),
          ),
        )
      : [scoreCandidate(hint.tonic, hint.mode, notes, phraseEndings)];
  return Object.freeze(candidates.sort(compareCandidates));
}
