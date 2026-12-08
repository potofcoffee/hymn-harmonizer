import { ValidationError } from '../core/errors.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import {
  addExactTime,
  compareExactTime,
  createExactTime,
  parseExactTime,
} from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';

/** Common triad, suspended, and seventh qualities for supplied M1 chords. */
export type ChordQuality =
  | 'major'
  | 'minor'
  | 'diminished'
  | 'augmented'
  | 'sus2'
  | 'sus4'
  | 'major-seventh'
  | 'dominant-seventh'
  | 'minor-seventh'
  | 'diminished-seventh'
  | 'half-diminished-seventh';

/** A timed, caller-supplied chord. M1 treats every supplied chord as pinned. */
export interface TimedChord {
  readonly root: SpelledPitch;
  readonly quality: ChordQuality;
  readonly start: ExactTime;
  readonly duration: ExactTime;
}

const MAX_CHORD_EVENTS = 4096;
const ZERO = createExactTime(0, 1);

/** Semitone tone sets relative to the root, shared by analysis and voicing. */
export const CHORD_INTERVALS: Readonly<
  Record<ChordQuality, readonly number[]>
> = Object.freeze({
  major: Object.freeze([0, 4, 7]),
  minor: Object.freeze([0, 3, 7]),
  diminished: Object.freeze([0, 3, 6]),
  augmented: Object.freeze([0, 4, 8]),
  sus2: Object.freeze([0, 2, 7]),
  sus4: Object.freeze([0, 5, 7]),
  'major-seventh': Object.freeze([0, 4, 7, 11]),
  'dominant-seventh': Object.freeze([0, 4, 7, 10]),
  'minor-seventh': Object.freeze([0, 3, 7, 10]),
  'diminished-seventh': Object.freeze([0, 3, 6, 9]),
  'half-diminished-seventh': Object.freeze([0, 3, 6, 10]),
});

export function isChordQuality(value: unknown): value is ChordQuality {
  return (
    value === 'major' ||
    value === 'minor' ||
    value === 'diminished' ||
    value === 'augmented' ||
    value === 'sus2' ||
    value === 'sus4' ||
    value === 'major-seventh' ||
    value === 'dominant-seventh' ||
    value === 'minor-seventh' ||
    value === 'diminished-seventh' ||
    value === 'half-diminished-seventh'
  );
}

/** Validate and freeze a timed, ordered sequence of supported chords. */
export function validateChordSequence(input: unknown): readonly TimedChord[] {
  if (!Array.isArray(input)) {
    throw new ValidationError('Chord sequence must be an array', '$.chords');
  }
  if (input.length > MAX_CHORD_EVENTS) {
    throw new ValidationError('Chord sequence exceeds 4096 events', '$.chords');
  }
  if (input.length === 0) {
    throw new ValidationError('Chord sequence must not be empty', '$.chords');
  }
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Chord events may not be missing',
        `$.chords[${index}]`,
      );
    }
  }

  const chords: TimedChord[] = [];
  let previousStart: ExactTime | undefined;
  let previousEnd: ExactTime | undefined;

  input.forEach((rawChord: unknown, index: number) => {
    const path = `$.chords[${index}]`;
    const value = validateRecord(
      rawChord,
      ['root', 'quality', 'start', 'duration'],
      path,
    );
    if (!isChordQuality(value.quality)) {
      throw new ValidationError('Unsupported chord quality', `${path}.quality`);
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
    const start = parseExactTime(value.start, `${path}.start`);
    const duration = parseExactTime(value.duration, `${path}.duration`);
    if (compareExactTime(start, ZERO) < 0) {
      throw new ValidationError(
        'Chord start must be nonnegative',
        `${path}.start`,
      );
    }
    if (compareExactTime(duration, ZERO) <= 0) {
      throw new ValidationError(
        'Chord duration must be positive',
        `${path}.duration`,
      );
    }
    const end = addExactTime(start, duration);
    if (
      previousStart !== undefined &&
      compareExactTime(start, previousStart) < 0
    ) {
      throw new ValidationError(
        'Chord events must be ordered by start time',
        `${path}.start`,
      );
    }
    if (previousEnd !== undefined && compareExactTime(start, previousEnd) < 0) {
      throw new ValidationError(
        'Chord events may not overlap',
        `${path}.start`,
      );
    }
    chords.push(
      Object.freeze({ root, quality: value.quality, start, duration }),
    );
    previousStart = start;
    previousEnd = end;
  });
  return Object.freeze(chords);
}
