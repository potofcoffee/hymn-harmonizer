import { describe, expect, it } from 'vitest';
import { exportMidi, parseMidi } from '../../src/adapters/midi.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const score = () => ({
  title: 'MIDI original',
  key: {
    tonic: { letter: 'F', accidental: 1, octave: 4 },
    mode: 'major',
  },
  meter: { numerator: 3, denominator: 4 },
  melody: [
    {
      kind: 'note',
      pitch: { letter: 'F', accidental: 1, octave: 4 },
      start: time(0),
      duration: time(1, 2),
    },
    {
      kind: 'rest',
      start: time(1, 2),
      duration: time(1, 2),
    },
    {
      kind: 'note',
      pitch: { letter: 'C', accidental: 1, octave: 5 },
      start: time(1),
      duration: time(2),
    },
  ],
  chords: [
    {
      root: { letter: 'F', accidental: 1, octave: 3 },
      quality: 'major',
      start: time(0),
      duration: time(1),
    },
    {
      root: { letter: 'C', accidental: 0, octave: 2 },
      quality: 'dominant-seventh',
      start: time(1),
      duration: time(2),
    },
  ],
});

function text(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function withTrackEvents(events: readonly number[]): Uint8Array {
  const length = events.length;
  return Uint8Array.from([
    0x4d,
    0x54,
    0x68,
    0x64,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    0x01,
    0xe0,
    0x4d,
    0x54,
    0x72,
    0x6b,
    (length >>> 24) & 0xff,
    (length >>> 16) & 0xff,
    (length >>> 8) & 0xff,
    length & 0xff,
    ...events,
  ]);
}

const END_OF_TRACK = [0, 0xff, 0x2f, 0];

describe('MIDI adapter', () => {
  it('round-trips notes, rests, chords, key and meter', () => {
    const input = score();
    const bytes = exportMidi(input);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(text(bytes, 0, 4)).toBe('MThd');
    expect(text(bytes, 14, 4)).toBe('MTrk');
    expect(parseMidi(bytes)).toEqual(input);
    expect(parseMidi([...bytes])).toEqual(input);
    expect(exportMidi(parseMidi(bytes))).toEqual(bytes);
  });

  it('rejects non-SMF headers and truncated or wrong-format data', () => {
    const bytes = exportMidi(score());
    expect(() => parseMidi('not bytes')).toThrowError(
      'MIDI input must be bytes',
    );
    expect(() => parseMidi(bytes.subarray(0, 10))).toThrowError(
      'MIDI header is truncated',
    );
    const wrongFormat = Uint8Array.from(bytes);
    wrongFormat[9] = 1;
    expect(() => parseMidi(wrongFormat)).toThrowError('Only format 0');
    const wrongDivision = Uint8Array.from(bytes);
    wrongDivision[12] = 0x01;
    wrongDivision[13] = 0xe1;
    expect(() => parseMidi(wrongDivision)).toThrowError('Only format 0');
    expect(() => parseMidi(bytes.subarray(0, bytes.length - 4))).toThrowError(
      'MIDI track is truncated',
    );
  });

  it('rejects running status, unclosed notes and invalid variable lengths', () => {
    expect(() =>
      parseMidi(withTrackEvents([0, 0x03, ...END_OF_TRACK])),
    ).toThrowError('Running MIDI status is not supported');
    expect(() =>
      parseMidi(withTrackEvents([0, 0x90, 0x40, 0x7f, ...END_OF_TRACK])),
    ).toThrowError('Unclosed MIDI notes');
    expect(() =>
      parseMidi(withTrackEvents([0, 0x80, 0x40, 0x00, ...END_OF_TRACK])),
    ).toThrowError('MIDI note-off without note-on');
    expect(() =>
      parseMidi(withTrackEvents([0x80, 0x80, 0x80, 0x80, 0, 0xff, 0x2f, 0])),
    ).toThrowError('Invalid MIDI variable-length quantity');
    expect(() =>
      parseMidi(withTrackEvents([0, 0xb0, 0x07, 0x64, ...END_OF_TRACK])),
    ).toThrowError('Unsupported MIDI status byte');
  });

  it('rejects malformed name-spaced annotations', () => {
    const label = [...new TextEncoder().encode('HH:bad')];
    expect(() =>
      parseMidi(
        withTrackEvents([
          0,
          0xff,
          0x01,
          label.length,
          ...label,
          ...END_OF_TRACK,
        ]),
      ),
    ).toThrowError('Invalid MIDI text annotation');
  });

  it('enforces byte and grid budgets', () => {
    expect(() => parseMidi(new Uint8Array(1024 * 1024 + 1))).toThrowError(
      'MIDI input exceeds 1 MiB',
    );
    expect(() =>
      exportMidi({
        ...score(),
        melody: [
          {
            kind: 'note',
            pitch: { letter: 'C', accidental: 0, octave: 4 },
            start: time(0),
            duration: time(1, 7),
          },
        ],
      }),
    ).toThrowError('not representable on the 480-tick grid');
  });
});
