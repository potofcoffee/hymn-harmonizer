import { ValidationError } from './errors.js';
import { createSpelledPitch } from './pitch.js';
import type { SpelledPitch } from './pitch.js';
import {
  addExactTime,
  compareExactTime,
  createExactTime,
  parseExactTime,
} from './time.js';
import type { ExactTime } from './time.js';
import { validateRecord } from './validation.js';

/** A sounding melody event with its original written pitch and exact timing. */
export interface MelodyNote {
  readonly kind: 'note';
  readonly pitch: SpelledPitch;
  readonly start: ExactTime;
  readonly duration: ExactTime;
}

/** A notated silence in the melody. */
export interface MelodyRest {
  readonly kind: 'rest';
  readonly start: ExactTime;
  readonly duration: ExactTime;
}

/** A single non-overlapping note or rest in a monophonic melody. */
export type MelodyEvent = MelodyNote | MelodyRest;

const MAX_MELODY_EVENTS = 4096;
const ZERO = createExactTime(0, 1);

/** Validate, normalize, and freeze an ordered monophonic event list. */
export function validateMelody(input: unknown): readonly MelodyEvent[] {
  if (!Array.isArray(input)) {
    throw new ValidationError('Melody must be an array', '$.melody');
  }
  if (input.length > MAX_MELODY_EVENTS) {
    throw new ValidationError('Melody exceeds 4096 events', '$.melody');
  }
  if (input.length === 0) {
    throw new ValidationError(
      'Melody must include a sounding note',
      '$.melody',
    );
  }
  for (let index = 0; index < input.length; index += 1) {
    if (!Object.hasOwn(input, index)) {
      throw new ValidationError(
        'Melody events may not be missing',
        `$.melody[${index}]`,
      );
    }
  }

  const events: MelodyEvent[] = [];
  let previousStart: ExactTime | undefined;
  let previousEnd: ExactTime | undefined;
  let hasSoundingNote = false;

  input.forEach((rawEvent: unknown, index: number) => {
    const path = `$.melody[${index}]`;
    const value = validateRecord(rawEvent, ['kind', 'start', 'duration'], path);
    if (value.kind !== 'note' && value.kind !== 'rest') {
      throw new ValidationError(
        'Event kind must be note or rest',
        `${path}.kind`,
      );
    }
    const start = parseExactTime(value.start, `${path}.start`);
    const duration = parseExactTime(value.duration, `${path}.duration`);
    if (compareExactTime(start, ZERO) < 0) {
      throw new ValidationError(
        'Event start must be nonnegative',
        `${path}.start`,
      );
    }
    if (compareExactTime(duration, ZERO) <= 0) {
      throw new ValidationError(
        'Event duration must be positive',
        `${path}.duration`,
      );
    }
    const end = addExactTime(start, duration);
    if (
      previousStart !== undefined &&
      compareExactTime(start, previousStart) < 0
    ) {
      throw new ValidationError(
        'Melody events must be ordered by start time',
        `${path}.start`,
      );
    }
    if (previousEnd !== undefined && compareExactTime(start, previousEnd) < 0) {
      throw new ValidationError(
        'Melody events may not overlap',
        `${path}.start`,
      );
    }

    if (value.kind === 'note') {
      if (!Object.hasOwn(value, 'pitch')) {
        throw new ValidationError(
          'Missing required field: pitch',
          `${path}.pitch`,
        );
      }
      let pitch: SpelledPitch;
      try {
        pitch = createSpelledPitch(value.pitch);
      } catch (error) {
        if (error instanceof ValidationError) {
          throw new ValidationError(error.message, `${path}.pitch`);
        }
        throw error;
      }
      events.push(Object.freeze({ kind: 'note', pitch, start, duration }));
      hasSoundingNote = true;
    } else {
      if (Object.hasOwn(value, 'pitch')) {
        throw new ValidationError(
          'Rest events may not include a pitch',
          `${path}.pitch`,
        );
      }
      events.push(Object.freeze({ kind: 'rest', start, duration }));
    }
    previousStart = start;
    previousEnd = end;
  });

  if (!hasSoundingNote) {
    throw new ValidationError(
      'Melody must include a sounding note',
      '$.melody',
    );
  }
  return Object.freeze(events);
}
