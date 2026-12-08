import { ValidationError } from '../core/errors.js';
import { pitchClass, pitchHeight } from '../core/pitch.js';
import type { MelodyEvent, MelodyNote } from '../core/melody.js';
import type { TimedChord } from '../harmony/chord.js';
import { addExactTime, compareExactTime } from '../core/time.js';

/** Classification for a sounding melody event against its supplied chord. */
export type ToneClassification =
  'chord-tone' | 'passing-tone' | 'neighbor-tone' | 'other';

/** A sounding melody note with the chord used for its classification. */
export interface ClassifiedMelodyTone {
  readonly eventIndex: number;
  readonly chordIndex: number;
  readonly pitch: MelodyNote['pitch'];
  readonly classification: ToneClassification;
}

const CHORD_INTERVALS: Readonly<
  Record<TimedChord['quality'], readonly number[]>
> = {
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

function isNearStep(left: bigint, right: bigint): boolean {
  const distance = left >= right ? left - right : right - left;
  return distance === 1n || distance === 2n;
}

/** Identify simple adjacent-note passing or neighbor motion independent of harmony. */
export function classifyMelodyMotion(
  events: readonly MelodyEvent[],
  index: number,
): 'passing-tone' | 'neighbor-tone' | undefined {
  const current = events[index];
  const previous = index > 0 ? events[index - 1] : undefined;
  const next = index + 1 < events.length ? events[index + 1] : undefined;
  if (
    current?.kind !== 'note' ||
    previous?.kind !== 'note' ||
    next?.kind !== 'note'
  ) {
    return undefined;
  }

  const previousHeight = pitchHeight(previous.pitch);
  const currentHeight = pitchHeight(current.pitch);
  const nextHeight = pitchHeight(next.pitch);
  const movesUp = previousHeight < currentHeight && currentHeight < nextHeight;
  const movesDown =
    previousHeight > currentHeight && currentHeight > nextHeight;
  if (
    (movesUp || movesDown) &&
    isNearStep(previousHeight, currentHeight) &&
    isNearStep(currentHeight, nextHeight)
  ) {
    return 'passing-tone';
  }
  if (
    previousHeight === nextHeight &&
    isNearStep(previousHeight, currentHeight)
  ) {
    return 'neighbor-tone';
  }
  return undefined;
}

/** Classify each sounding note at its onset; rests interrupt melodic patterns. */
export function classifyMelodyTones(
  events: readonly MelodyEvent[],
  chords: readonly TimedChord[],
): readonly ClassifiedMelodyTone[] {
  const result: ClassifiedMelodyTone[] = [];
  let chordIndex = 0;
  events.forEach((event, eventIndex) => {
    if (event.kind === 'rest') {
      return;
    }
    while (chordIndex < chords.length) {
      const currentChord = chords[chordIndex];
      if (currentChord === undefined) {
        break;
      }
      const chordEnd = addExactTime(currentChord.start, currentChord.duration);
      if (compareExactTime(event.start, chordEnd) < 0) {
        break;
      }
      chordIndex += 1;
    }
    const chord = chords[chordIndex];
    if (chord === undefined || compareExactTime(event.start, chord.start) < 0) {
      throw new ValidationError(
        'No chord covers sounding note onset',
        `$.melody[${eventIndex}].start`,
      );
    }
    const interval =
      (pitchClass(event.pitch) - pitchClass(chord.root) + 12) % 12;
    const classification: ToneClassification = CHORD_INTERVALS[
      chord.quality
    ].includes(interval)
      ? 'chord-tone'
      : (classifyMelodyMotion(events, eventIndex) ?? 'other');
    result.push(
      Object.freeze({
        eventIndex,
        chordIndex,
        pitch: event.pitch,
        classification,
      }),
    );
  });
  return Object.freeze(result);
}
