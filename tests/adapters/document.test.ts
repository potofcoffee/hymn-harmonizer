import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import { createExactTime } from '../../src/core/time.js';
import {
  ADAPTER_TICKS_PER_QUARTER,
  abcToKey,
  exactTimeToTicks,
  formatChordSymbol,
  formatExactTime,
  formatPitchName,
  keyFromFifths,
  keyToAbc,
  keyToFifths,
  parseChordSymbol,
  parseExactTimeText,
  parsePitchName,
  ticksToExactTime,
  validateScoreDocument,
} from '../../src/adapters/document.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const document = () => ({
  title: 'Original',
  key: {
    tonic: { letter: 'C', accidental: 0, octave: 4 },
    mode: 'major' as const,
  },
  meter: { numerator: 4, denominator: 4 },
  melody: [
    {
      kind: 'note' as const,
      pitch: { letter: 'C', accidental: 0, octave: 4 },
      start: time(0),
      duration: time(1),
    },
  ],
  chords: [
    {
      root: { letter: 'C', accidental: 0, octave: 3 },
      quality: 'major' as const,
      start: time(0),
      duration: time(1),
    },
  ],
});

describe('adapter canonical document', () => {
  it('validates and freezes scores with optional key and meter', () => {
    const result = validateScoreDocument(document());
    expect(result.title).toBe('Original');
    expect(result.key?.mode).toBe('major');
    expect(result.meter).toEqual({ numerator: 4, denominator: 4 });
    expect(Object.isFrozen(result)).toBe(true);
    expect(
      validateScoreDocument({
        title: 'No hints',
        melody: result.melody,
        chords: result.chords,
      }).key,
    ).toBeUndefined();
  });

  it('rejects invalid titles, hints and oversized input', () => {
    expect(() =>
      validateScoreDocument({ ...document(), title: '' }),
    ).not.toThrow();
    expect(() =>
      validateScoreDocument({ ...document(), title: 7 }),
    ).toThrowError('title must be a string');
    expect(() =>
      validateScoreDocument({
        ...document(),
        key: {
          tonic: { letter: 'H', accidental: 0, octave: 4 },
          mode: 'major',
        },
      }),
    ).toThrowError('Invalid spelled pitch');
    expect(() =>
      validateScoreDocument({
        ...document(),
        key: {
          tonic: { letter: 'C', accidental: 0, octave: 4 },
          mode: 'dorian',
        },
      }),
    ).toThrowError('Key mode must be major or minor');
    expect(() =>
      validateScoreDocument({
        ...document(),
        meter: { numerator: 0, denominator: 4 },
      }),
    ).toThrowError('numerator must be an integer from 1 through 32');
    expect(() =>
      validateScoreDocument({
        ...document(),
        chords: Array.from({ length: 65 }, () => document().chords[0]),
      }),
    ).toThrowError('Adapter chord sequence is limited to 64 events');
    expect(() =>
      validateScoreDocument({
        ...document(),
        melody: Array.from({ length: 257 }, () => document().melody[0]),
      }),
    ).toThrowError('Adapter melody is limited to 256 events');
  });

  it('converts exact times to and from the shared tick grid', () => {
    expect(ADAPTER_TICKS_PER_QUARTER).toBe(480);
    expect(exactTimeToTicks(createExactTime(3, 4))).toBe(360);
    expect(ticksToExactTime(360)).toEqual(time(3, 4));
    expect(formatExactTime(createExactTime(3, 4))).toBe('3/4');
    expect(parseExactTimeText('3/4', '$.time')).toEqual(time(3, 4));
    expect(() => exactTimeToTicks(createExactTime(1, 7))).toThrowError(
      'not representable',
    );
    expect(() => ticksToExactTime(-1)).toThrowError('Invalid tick count');
    expect(() => parseExactTimeText('abc', '$.time')).toThrowError(
      'Invalid exact-time annotation',
    );
  });

  it('round-trips key signatures through fifths and ABC labels', () => {
    const keys = [
      { letter: 'C' as const, accidental: 0 },
      { letter: 'F' as const, accidental: 1 },
      { letter: 'B' as const, accidental: -1 },
      { letter: 'A' as const, accidental: -1 },
    ];
    for (const spelling of keys) {
      for (const mode of ['major', 'minor'] as const) {
        const key = {
          tonic: createSpelledPitch({ ...spelling, octave: 4 }),
          mode,
        };
        expect(keyFromFifths(keyToFifths(key), mode)).toEqual(key);
        expect(abcToKey(keyToAbc(key))).toEqual(key);
      }
    }
    expect(
      keyToFifths({
        tonic: createSpelledPitch({ letter: 'G', accidental: 0, octave: 4 }),
        mode: 'major',
      }),
    ).toBe(1);
    expect(() => keyFromFifths(99, 'major')).toThrowError(
      'Unsupported key signature',
    );
  });

  it('round-trips spelled chord labels and pitch names', () => {
    for (const quality of [
      'major',
      'minor',
      'diminished',
      'augmented',
      'sus2',
      'sus4',
      'major-seventh',
      'dominant-seventh',
      'minor-seventh',
      'diminished-seventh',
      'half-diminished-seventh',
    ] as const) {
      const root = createSpelledPitch({
        letter: 'F',
        accidental: 1,
        octave: 3,
      });
      const parsed = parseChordSymbol(
        formatChordSymbol({ root, quality, start: time(0), duration: time(1) }),
      );
      expect(parsed.quality).toBe(quality);
      expect(parsed.root).toEqual({ letter: 'F', accidental: 1, octave: 4 });
    }
    expect(parseChordSymbol('Bb7').quality).toBe('dominant-seventh');
    expect(() => parseChordSymbol('Cfoo')).toThrowError(
      'Unsupported chord quality label',
    );
    for (const pitch of [
      createSpelledPitch({ letter: 'C', accidental: 1, octave: 4 }),
      createSpelledPitch({ letter: 'B', accidental: -2, octave: 2 }),
      createSpelledPitch({ letter: 'G', accidental: 2, octave: 6 }),
    ]) {
      expect(parsePitchName(formatPitchName(pitch))).toEqual(pitch);
    }
    expect(() => parsePitchName('H4')).toThrowError('Invalid pitch name');
    expect(() => parsePitchName('C12')).toThrowError(
      'Pitch octave outside adapter range',
    );
  });
});
