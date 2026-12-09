import { ValidationError } from '../core/errors.js';
import { createSpelledPitch, pitchHeight } from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import type { ExactTime } from '../core/time.js';
import type { MelodyEvent } from '../core/melody.js';
import type { TimedChord } from '../harmony/chord.js';
import {
  ADAPTER_TICKS_PER_QUARTER,
  formatChordSymbol,
  keyFromFifths,
  keyToFifths,
  parseChordSymbol,
  ticksToExactTime,
  validateScoreDocument,
  type ScoreDocument,
} from './document.js';

const MAX_MIDI_BYTES = 1024 * 1024;
const MAX_EVENTS = 20_000;
const MAX_NOTES = 256;
const MAX_CHORDS = 64;
const CHORD_TEXT_PREFIX = 'HH:';

const MIDI_PITCH_CLASSES: readonly {
  readonly letter: PitchLetter;
  readonly accidental: -1 | 0 | 1;
}[] = Object.freeze([
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'D', accidental: 1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'G', accidental: 1 },
  { letter: 'A', accidental: 0 },
  { letter: 'A', accidental: 1 },
  { letter: 'B', accidental: 0 },
]);

interface MidiEvent {
  readonly tick: number;
  readonly order: number;
  readonly bytes: readonly number[];
}

function encoder(): TextEncoder {
  return new TextEncoder();
}

function decoder(): TextDecoder {
  return new TextDecoder('utf-8', { fatal: true });
}

function toByteArray(input: unknown): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (Array.isArray(input)) {
    if (
      input.some(
        (value) =>
          typeof value !== 'number' ||
          !Number.isSafeInteger(value) ||
          value < 0 ||
          value > 255,
      )
    ) {
      throw new ValidationError('MIDI bytes must be 0–255', '$');
    }
    return Uint8Array.from(input as number[]);
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  throw new ValidationError('MIDI input must be bytes', '$');
}

function numberToBytes(value: number, length: number): number[] {
  const bytes: number[] = [];
  for (let index = length - 1; index >= 0; index -= 1) {
    bytes.push((value >>> (8 * index)) & 0xff);
  }
  return bytes;
}

function variableLengthQuantity(value: number): number[] {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0x0fffffff) {
    throw new ValidationError('MIDI tick out of range', '$.midi.tick');
  }
  const bytes = [value & 0x7f];
  let remainder = value >>> 7;
  while (remainder > 0) {
    bytes.unshift((remainder & 0x7f) | 0x80);
    remainder >>>= 7;
  }
  return bytes;
}

function metaEvent(type: number, data: readonly number[]): number[] {
  return [0xff, type, ...variableLengthQuantity(data.length), ...data];
}

/** Export a canonical score as a single-track SMF format 0 byte array. */
export function exportMidi(input: unknown): Uint8Array {
  const document = validateScoreDocument(input);
  const events: MidiEvent[] = [];
  let order = 0;
  const add = (tick: number, bytes: readonly number[]): void => {
    events.push({ tick, order, bytes });
    order += 1;
  };

  add(0, metaEvent(0x03, [...encoder().encode(document.title)]));
  add(0, metaEvent(0x51, [0x07, 0xa1, 0x20]));
  const meter = document.meter ?? { numerator: 4, denominator: 4 };
  if ((meter.denominator & (meter.denominator - 1)) !== 0) {
    throw new ValidationError(
      'MIDI time signature denominator must be a power of two',
      '$.meter.denominator',
    );
  }
  const exponent = Math.log2(meter.denominator);
  add(0, metaEvent(0x58, [meter.numerator, exponent, 24, 8]));
  if (document.key !== undefined) {
    add(
      0,
      metaEvent(0x59, [
        keyToFifths(document.key) & 0xff,
        document.key.mode === 'minor' ? 1 : 0,
      ]),
    );
  }

  for (const chord of document.chords) {
    const startTicks =
      (chord.start.numerator * ADAPTER_TICKS_PER_QUARTER) /
      chord.start.denominator;
    const durationTicks =
      (chord.duration.numerator * ADAPTER_TICKS_PER_QUARTER) /
      chord.duration.denominator;
    const text = `${CHORD_TEXT_PREFIX}${startTicks}:${durationTicks}:${chord.root.octave}:${formatChordSymbol(chord)}`;
    add(startTicks, metaEvent(0x01, [...encoder().encode(text)]));
  }

  for (const event of document.melody) {
    const startTicks =
      (event.start.numerator * ADAPTER_TICKS_PER_QUARTER) /
      event.start.denominator;
    const durationTicks =
      (event.duration.numerator * ADAPTER_TICKS_PER_QUARTER) /
      event.duration.denominator;
    if (event.kind === 'rest') {
      const text = `HH:rest:${startTicks}:${durationTicks}`;
      add(startTicks, metaEvent(0x01, [...encoder().encode(text)]));
      continue;
    }
    if (
      !Number.isSafeInteger(startTicks) ||
      !Number.isSafeInteger(durationTicks)
    ) {
      throw new ValidationError(
        'MIDI note timing is not representable on the 480-tick grid',
        '$.melody',
      );
    }
    const note = Number(pitchHeight(event.pitch)) + 12;
    add(startTicks, [0x90, note, 0x7f]);
    add(startTicks + durationTicks, [0x80, note, 0x00]);
  }

  events.sort((left, right) =>
    left.tick !== right.tick
      ? left.tick - right.tick
      : left.order - right.order,
  );
  const track: number[] = [];
  let previousTick = 0;
  for (const event of events) {
    track.push(
      ...variableLengthQuantity(event.tick - previousTick),
      ...event.bytes,
    );
    previousTick = event.tick;
  }
  track.push(0, 0xff, 0x2f, 0);
  if (track.length > MAX_MIDI_BYTES) {
    throw new ValidationError('MIDI track exceeds 1 MiB', '$.midi');
  }

  return Uint8Array.from([
    ...encoder().encode('MThd'),
    ...numberToBytes(6, 4),
    ...numberToBytes(0, 2),
    ...numberToBytes(1, 2),
    ...numberToBytes(ADAPTER_TICKS_PER_QUARTER, 2),
    ...encoder().encode('MTrk'),
    ...numberToBytes(track.length, 4),
    ...track,
  ]);
}

/** Parse a single-track SMF format 0 file exported by this adapter. */
export function parseMidi(input: unknown): ScoreDocument {
  const bytes = toByteArray(input);
  if (bytes.length > MAX_MIDI_BYTES) {
    throw new ValidationError('MIDI input exceeds 1 MiB', '$');
  }
  if (bytes.length < 14) {
    throw new ValidationError('MIDI header is truncated', '$.midi');
  }
  const text = (start: number, length: number): string =>
    decoder().decode(bytes.subarray(start, start + length));
  if (text(0, 4) !== 'MThd') {
    throw new ValidationError('Expected MThd header', '$.midi');
  }
  const headerLength = readNumber(bytes, 4, 4);
  const format = readNumber(bytes, 8, 2);
  const tracks = readNumber(bytes, 10, 2);
  const division = readNumber(bytes, 12, 2);
  if (
    headerLength < 6 ||
    format !== 0 ||
    tracks !== 1 ||
    division !== ADAPTER_TICKS_PER_QUARTER
  ) {
    throw new ValidationError(
      'Only format 0, single-track, 480-tick MIDI is supported',
      '$.midi.header',
    );
  }

  let cursor = 8 + headerLength;
  if (text(cursor, 4) !== 'MTrk') {
    throw new ValidationError('Expected MTrk chunk', '$.midi.track');
  }
  const trackLength = readNumber(bytes, cursor + 4, 4);
  const trackEnd = cursor + 8 + trackLength;
  if (trackEnd > bytes.length) {
    throw new ValidationError('MIDI track is truncated', '$.midi.track');
  }
  cursor += 8;

  let tick = 0;
  let eventCount = 0;
  let title = '';
  let meter:
    { readonly numerator: number; readonly denominator: number } | undefined;
  let key: ReturnType<typeof keyFromFifths> | undefined;
  const chordTexts: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly octave: number;
    readonly label: string;
  }[] = [];
  const restTexts: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
  }[] = [];
  const pendingNotes = new Map<number, number>();
  const notes: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly pitch: SpelledPitch;
  }[] = [];

  while (cursor < trackEnd) {
    const delta = readVariableLength(bytes, cursor);
    cursor = delta.next;
    tick += delta.value;
    eventCount += 1;
    if (eventCount > MAX_EVENTS || tick > 0x0fffffff) {
      throw new ValidationError('MIDI event budget exceeded', '$.midi.track');
    }
    const status = bytes[cursor];
    cursor += 1;
    if (status === undefined || status < 0x80) {
      throw new ValidationError(
        'Running MIDI status is not supported',
        '$.midi',
      );
    }
    if (status === 0xff) {
      const type = bytes[cursor];
      cursor += 1;
      const length = readVariableLength(bytes, cursor);
      cursor = length.next;
      const end = cursor + length.value;
      if (type === undefined || end > trackEnd) {
        throw new ValidationError('Malformed MIDI meta event', '$.midi.meta');
      }
      const data = bytes.subarray(cursor, end);
      cursor = end;
      if (type === 0x03) {
        title = decoder().decode(data).slice(0, 256);
      } else if (type === 0x58 && data.length >= 2) {
        const numerator = data[0] ?? 0;
        const exponent = data[1] ?? 0;
        if (numerator < 1 || exponent > 8) {
          throw new ValidationError(
            'Invalid MIDI time signature',
            '$.midi.meter',
          );
        }
        meter = { numerator, denominator: 2 ** exponent };
      } else if (type === 0x59 && data.length >= 2) {
        const rawFifths = data[0] ?? 0;
        const fifths = rawFifths > 127 ? rawFifths - 256 : rawFifths;
        const mode = data[1] === 1 ? 'minor' : 'major';
        key = keyFromFifths(fifths, mode);
      } else if (type === 0x01) {
        const annotation = decoder().decode(data);
        if (annotation.startsWith(CHORD_TEXT_PREFIX)) {
          const parts = annotation.slice(CHORD_TEXT_PREFIX.length).split(':');
          if (parts[0] === 'rest' && parts.length === 3) {
            restTexts.push({
              start: ticksToExactTime(Number(parts[1])),
              duration: ticksToExactTime(Number(parts[2])),
            });
          } else if (parts.length === 4) {
            const octave = Number(parts[2]);
            chordTexts.push({
              start: ticksToExactTime(Number(parts[0])),
              duration: ticksToExactTime(Number(parts[1])),
              octave,
              label: parts[3] ?? '',
            });
          } else {
            throw new ValidationError(
              'Invalid MIDI text annotation',
              '$.midi.text',
            );
          }
        }
      } else if (type === 0x2f) {
        break;
      }
      continue;
    }
    if (status !== 0x90 && status !== 0x80) {
      throw new ValidationError('Unsupported MIDI status byte', '$.midi.event');
    }
    const note = bytes[cursor];
    const velocity = bytes[cursor + 1];
    cursor += 2;
    if (note === undefined || velocity === undefined) {
      throw new ValidationError('Truncated MIDI note event', '$.midi.event');
    }
    if (status === 0x90 && velocity > 0) {
      pendingNotes.set(note, tick);
    } else {
      const start = pendingNotes.get(note);
      pendingNotes.delete(note);
      if (start === undefined) {
        throw new ValidationError(
          'MIDI note-off without note-on',
          '$.midi.note',
        );
      }
      notes.push({
        start: ticksToExactTime(start),
        duration: ticksToExactTime(tick - start),
        pitch: pitchFromMidi(note),
      });
    }
    if (notes.length > MAX_NOTES || chordTexts.length > MAX_CHORDS) {
      throw new ValidationError('MIDI content budget exceeded', '$.midi');
    }
  }

  if (pendingNotes.size > 0) {
    throw new ValidationError('Unclosed MIDI notes', '$.midi.note');
  }
  notes.sort((left, right) => {
    const start =
      left.start.numerator * right.start.denominator -
      right.start.numerator * left.start.denominator;
    if (start !== 0) {
      return start;
    }
    return Number(pitchHeight(left.pitch) - pitchHeight(right.pitch));
  });
  const allEvents: readonly MelodyEvent[] = [
    ...notes.map((note) =>
      Object.freeze({
        kind: 'note' as const,
        pitch: note.pitch,
        start: note.start,
        duration: note.duration,
      }),
    ),
    ...restTexts.map((rest) =>
      Object.freeze({
        kind: 'rest' as const,
        start: rest.start,
        duration: rest.duration,
      }),
    ),
  ].sort((left, right) => {
    const difference =
      left.start.numerator * right.start.denominator -
      right.start.numerator * left.start.denominator;
    return difference !== 0 ? difference : left.kind === 'rest' ? -1 : 1;
  });
  const melody: readonly MelodyEvent[] = Object.freeze(allEvents);
  const chords: readonly TimedChord[] = Object.freeze(
    chordTexts.map((text, index) => {
      const parsed = parseChordSymbol(text.label, `$.midi.chord[${index}]`);
      return Object.freeze({
        root: createSpelledPitch({ ...parsed.root, octave: text.octave }),
        quality: parsed.quality,
        start: text.start,
        duration: text.duration,
      });
    }),
  );

  const document: {
    title: string;
    melody: typeof melody;
    chords: typeof chords;
    key?: ReturnType<typeof keyFromFifths>;
    meter?: { readonly numerator: number; readonly denominator: number };
  } = { title, melody, chords };
  if (key !== undefined) {
    document.key = key;
  }
  if (meter !== undefined) {
    document.meter = meter;
  }
  return validateScoreDocument(document);
}

function readNumber(bytes: Uint8Array, start: number, length: number): number {
  if (start < 0 || start + length > bytes.length) {
    throw new ValidationError('MIDI data is truncated', '$.midi');
  }
  let value = 0;
  for (let index = 0; index < length; index += 1) {
    value = value * 256 + (bytes[start + index] ?? 0);
  }
  return value;
}

function readVariableLength(
  bytes: Uint8Array,
  start: number,
): { readonly value: number; readonly next: number } {
  let value = 0;
  let cursor = start;
  for (let index = 0; index < 4; index += 1) {
    const byte = bytes[cursor];
    if (byte === undefined) {
      throw new ValidationError('Truncated MIDI delta time', '$.midi');
    }
    cursor += 1;
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      return { value, next: cursor };
    }
  }
  throw new ValidationError('Invalid MIDI variable-length quantity', '$.midi');
}

function pitchFromMidi(note: number): SpelledPitch {
  const spelling = MIDI_PITCH_CLASSES[note % 12];
  if (spelling === undefined) {
    throw new ValidationError('Invalid MIDI note number', '$.midi.note');
  }
  return createSpelledPitch({
    ...spelling,
    octave: Math.floor(note / 12) - 1,
  });
}
