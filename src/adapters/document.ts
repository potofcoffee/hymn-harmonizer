import { ValidationError } from '../core/errors.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyEvent } from '../core/melody.js';
import { createSpelledPitch, pitchToString } from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import { createExactTime, exactTimeToString } from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';
import { isChordQuality, validateChordSequence } from '../harmony/chord.js';
import type { ChordQuality, TimedChord } from '../harmony/chord.js';
import { QUALITY_SUFFIX } from '../arrangement/guitar-labels.js';

/** Key hint preserved by adapters that support key metadata. */
export interface AdapterKeyHint {
  readonly tonic: SpelledPitch;
  readonly mode: 'major' | 'minor';
}

/** Meter hint preserved by adapters that support time signatures. */
export interface AdapterMeter {
  readonly numerator: number;
  readonly denominator: number;
}

/** Canonical, format-independent score used by every adapter. */
export interface ScoreDocument {
  readonly title: string;
  readonly key?: AdapterKeyHint;
  readonly meter?: AdapterMeter;
  readonly melody: readonly MelodyEvent[];
  readonly chords: readonly TimedChord[];
}

/** Shared quantization grid; all adapter durations must be an integer number of ticks. */
export const ADAPTER_TICKS_PER_QUARTER = 480;

const MAX_TITLE_LENGTH = 256;
const MAX_MELODY_EVENTS = 256;
const MAX_CHORD_EVENTS = 64;
const MAX_METER_VALUE = 32;

const KEY_FIFTHS: Readonly<Record<string, number>> = Object.freeze({
  'C:major': 0,
  'C#:major': 7,
  'D:major': 2,
  'Eb:major': -3,
  'E:major': 4,
  'F:major': -1,
  'F#:major': 6,
  'G:major': 1,
  'Ab:major': -4,
  'A:major': 3,
  'Bb:major': -2,
  'B:major': 5,
  'C:minor': -3,
  'C#:minor': 4,
  'D:minor': -1,
  'Eb:minor': -6,
  'E:minor': 1,
  'F:minor': -4,
  'F#:minor': 3,
  'G:minor': -2,
  'Ab:minor': -7,
  'A:minor': 0,
  'Bb:minor': -5,
  'B:minor': 2,
});

const SUFFIX_TO_QUALITY: Readonly<Record<string, ChordQuality>> = Object.freeze(
  (() => {
    const map: Record<string, ChordQuality> = {};
    for (const [quality, suffix] of Object.entries(QUALITY_SUFFIX)) {
      if (isChordQuality(quality)) {
        map[suffix] = quality;
      }
    }
    return map;
  })(),
);

/** Validate and freeze a canonical adapter document with explicit size bounds. */
export function validateScoreDocument(input: unknown): ScoreDocument {
  const value = validateRecord(input, ['title', 'melody', 'chords']);
  if (
    typeof value.title !== 'string' ||
    value.title.length > MAX_TITLE_LENGTH
  ) {
    throw new ValidationError(
      `title must be a string of at most ${MAX_TITLE_LENGTH} characters`,
      '$.title',
    );
  }
  if (Array.isArray(value.melody) && value.melody.length > MAX_MELODY_EVENTS) {
    throw new ValidationError(
      `Adapter melody is limited to ${MAX_MELODY_EVENTS} events`,
      '$.melody',
    );
  }
  if (Array.isArray(value.chords) && value.chords.length > MAX_CHORD_EVENTS) {
    throw new ValidationError(
      `Adapter chord sequence is limited to ${MAX_CHORD_EVENTS} events`,
      '$.chords',
    );
  }
  const melody = validateMelody(value.melody);
  const chords = validateChordSequence(value.chords);
  const document: {
    title: string;
    melody: readonly MelodyEvent[];
    chords: readonly TimedChord[];
    key?: AdapterKeyHint;
    meter?: AdapterMeter;
  } = { title: value.title, melody, chords };
  if (value.key !== undefined) {
    const keyValue = validateRecord(value.key, ['tonic', 'mode'], '$.key');
    let tonic: SpelledPitch;
    try {
      tonic = createSpelledPitch(keyValue.tonic);
    } catch (error) {
      if (error instanceof ValidationError) {
        throw new ValidationError(error.message, '$.key.tonic');
      }
      throw error;
    }
    if (keyValue.mode !== 'major' && keyValue.mode !== 'minor') {
      throw new ValidationError(
        'Key mode must be major or minor',
        '$.key.mode',
      );
    }
    document.key = Object.freeze({ tonic, mode: keyValue.mode });
  }
  if (value.meter !== undefined) {
    const meterValue = validateRecord(
      value.meter,
      ['numerator', 'denominator'],
      '$.meter',
    );
    for (const field of ['numerator', 'denominator'] as const) {
      const component = meterValue[field];
      if (
        typeof component !== 'number' ||
        !Number.isSafeInteger(component) ||
        component < 1 ||
        component > MAX_METER_VALUE
      ) {
        throw new ValidationError(
          `${field} must be an integer from 1 through ${MAX_METER_VALUE}`,
          `$.meter.${field}`,
        );
      }
    }
    document.meter = Object.freeze({
      numerator: meterValue.numerator as number,
      denominator: meterValue.denominator as number,
    });
  }
  return Object.freeze(document);
}

/** Convert an exact duration to the shared tick grid; reject non-integral ticks. */
export function exactTimeToTicks(value: ExactTime): number {
  const ticks =
    (value.numerator * ADAPTER_TICKS_PER_QUARTER) / value.denominator;
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new ValidationError(
      'Duration is not representable on the 480-ticks-per-quarter grid',
      '$.duration',
    );
  }
  return ticks;
}

/** Convert shared-grid ticks back to an exact rational time. */
export function ticksToExactTime(ticks: number): ExactTime {
  if (
    !Number.isSafeInteger(ticks) ||
    ticks < 0 ||
    ticks > Number.MAX_SAFE_INTEGER / ADAPTER_TICKS_PER_QUARTER
  ) {
    throw new ValidationError('Invalid tick count', '$.ticks');
  }
  return createExactTime(ticks, ADAPTER_TICKS_PER_QUARTER);
}

/** Serialize an exact time as `numerator/denominator` for text annotations. */
export function formatExactTime(value: ExactTime): string {
  return exactTimeToString(value);
}

/** Parse an integer or `numerator/denominator` text annotation. */
export function parseExactTimeText(input: string, path: string): ExactTime {
  if (!/^\d+(?:\/\d+)?$/.test(input)) {
    throw new ValidationError('Invalid exact-time annotation', path);
  }
  const [numerator, denominator] = input.split('/');
  return createExactTime(
    Number(numerator),
    denominator === undefined ? 1 : Number(denominator),
  );
}

/** MusicXML-style fifths value for a key hint. */
export function keyToFifths(key: AdapterKeyHint): number {
  const name = `${key.tonic.letter}${key.tonic.accidental > 0 ? '#' : key.tonic.accidental < 0 ? 'b' : ''}:${key.mode}`;
  const fifths = KEY_FIFTHS[name];
  if (fifths === undefined) {
    throw new ValidationError('Unsupported key spelling', '$.key');
  }
  return fifths;
}

/** Reconstruct a canonical key hint from a fifths value and mode. */
export function keyFromFifths(
  fifths: number,
  mode: 'major' | 'minor',
): AdapterKeyHint {
  for (const [name, value] of Object.entries(KEY_FIFTHS)) {
    const [spelling, keyMode] = name.split(':');
    if (value !== fifths || keyMode !== mode || spelling === undefined) {
      continue;
    }
    const letter = spelling[0] as PitchLetter;
    const accidentalText = spelling.slice(1);
    const accidental =
      accidentalText === '#' ? 1 : accidentalText === 'b' ? -1 : 0;
    return Object.freeze({
      tonic: createSpelledPitch({ letter, accidental, octave: 4 }),
      mode,
    });
  }
  throw new ValidationError('Unsupported key signature', '$.key');
}

/** ABC key field value, e.g. `F#m`. */
export function keyToAbc(key: AdapterKeyHint): string {
  const accidental = keyToAccidentalText(key.tonic);
  return `${key.tonic.letter}${accidental}${key.mode === 'minor' ? 'm' : ''}`;
}

/** Parse an ABC key field value. */
export function abcToKey(value: string): AdapterKeyHint {
  const match = /^([A-G])([#b]?)(m?)$/.exec(value.trim());
  if (match === null) {
    throw new ValidationError('Unsupported ABC key signature', '$.key');
  }
  const letter = match[1] as PitchLetter;
  return Object.freeze({
    tonic: createSpelledPitch({
      letter,
      accidental: match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0,
      octave: 4,
    }),
    mode: match[3] === 'm' ? 'minor' : 'major',
  });
}

function keyToAccidentalText(pitch: SpelledPitch): string {
  if (pitch.accidental > 0) {
    return '#'.repeat(pitch.accidental);
  }
  return 'b'.repeat(-pitch.accidental);
}

/** Format a timed chord as an international chord-symbol label. */
export function formatChordSymbol(chord: TimedChord): string {
  return `${pitchToString(chord.root).replace(/-?\d+$/, '')}${QUALITY_SUFFIX[chord.quality]}`;
}

/** Parse a supported international chord-symbol label. */
export function parseChordSymbol(
  value: string,
  path = '$.chord',
): { readonly root: SpelledPitch; readonly quality: ChordQuality } {
  const match = /^([A-G])(#{1,2}|b{1,2})?(.*)$/.exec(value.trim());
  if (match === null) {
    throw new ValidationError('Invalid chord label', path);
  }
  const accidentalText = match[2] ?? '';
  const quality = SUFFIX_TO_QUALITY[match[3] ?? ''];
  if (!isChordQuality(quality)) {
    throw new ValidationError('Unsupported chord quality label', path);
  }
  const accidental =
    accidentalText === ''
      ? 0
      : accidentalText.startsWith('#')
        ? accidentalText.length
        : -accidentalText.length;
  return Object.freeze({
    root: createSpelledPitch({
      letter: match[1] as PitchLetter,
      accidental,
      octave: 4,
    }),
    quality,
  });
}

/** Format a spelled pitch as an ASCII name such as `C#4` or `Bb3`. */
export function formatPitchName(pitch: SpelledPitch): string {
  return pitchToString(pitch);
}

/** Parse an ASCII pitch name produced by `formatPitchName`. */
export function parsePitchName(value: string, path = '$.pitch'): SpelledPitch {
  const match = /^([A-G])(#{1,2}|b{1,2})?(-?\d+)$/.exec(value.trim());
  if (match === null) {
    throw new ValidationError('Invalid pitch name', path);
  }
  const octave = Number(match[3]);
  if (octave < 0 || octave > 9) {
    throw new ValidationError('Pitch octave outside adapter range', path);
  }
  const accidentalText = match[2] ?? '';
  return createSpelledPitch({
    letter: match[1] as PitchLetter,
    accidental:
      accidentalText === ''
        ? 0
        : accidentalText.startsWith('#')
          ? accidentalText.length
          : -accidentalText.length,
    octave,
  });
}
