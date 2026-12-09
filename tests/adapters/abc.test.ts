import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import { createExactTime } from '../../src/core/time.js';
import { exportAbc, parseAbc } from '../../src/adapters/abc.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const score = () => ({
  title: 'ABC original',
  key: {
    tonic: { letter: 'B', accidental: -1, octave: 4 },
    mode: 'minor',
  },
  meter: { numerator: 6, denominator: 8 },
  melody: [
    {
      kind: 'note',
      pitch: { letter: 'B', accidental: -1, octave: 4 },
      start: time(0),
      duration: time(1, 2),
    },
    {
      kind: 'note',
      pitch: { letter: 'D', accidental: 1, octave: 5 },
      start: time(1, 2),
      duration: time(3, 2),
    },
    {
      kind: 'rest',
      start: time(2),
      duration: time(1, 4),
    },
    {
      kind: 'note',
      pitch: { letter: 'C', accidental: -2, octave: 3 },
      start: time(9, 4),
      duration: time(3, 4),
    },
  ],
  chords: [
    {
      root: { letter: 'B', accidental: -1, octave: 3 },
      quality: 'minor',
      start: time(0),
      duration: time(2),
    },
    {
      root: { letter: 'A', accidental: 0, octave: 2 },
      quality: 'dominant-seventh',
      start: time(2),
      duration: time(1),
    },
  ],
});

describe('ABC adapter', () => {
  it('round-trips exact times, accidentals, octaves, rests and chords', () => {
    const input = score();
    const text = exportAbc(input);
    expect(text).toContain('L:1/4');
    expect(text).toContain('K:Bbm');
    expect(text).toContain('%%HH chord');
    expect(parseAbc(text)).toEqual(input);
    expect(parseAbc(exportAbc(parseAbc(text)))).toEqual(input);
  });

  it('scales note lengths from the L field', () => {
    const parsed = parseAbc(
      'X:1\nT:Short\nM:4/4\nL:1/8\nK:C\n%%HH chord 0 1 C 3\nC D\n',
    );
    expect(parsed.melody).toHaveLength(2);
    expect(parsed.melody[0]).toMatchObject({
      pitch: { letter: 'C', accidental: 0, octave: 4 },
      start: time(0),
      duration: time(1, 2),
    });
    expect(parsed.melody[1]?.start).toEqual(time(1, 2));
  });

  it('reads quoted chord annotations in compatible external ABC', () => {
    const parsed = parseAbc(
      'X:1\nT:Chords\nK:C\n%%HH chord 0 2 C 3\n"C" C "G7" G\n',
    );
    expect(parsed.melody).toHaveLength(2);
    expect(parsed.chords).toHaveLength(1);
    expect(parsed.chords[0]?.quality).toBe('major');
  });

  it('rejects malformed ABC input and bounds', () => {
    expect(() => parseAbc(123)).toThrowError('ABC input must be a string');
    expect(() => parseAbc('x'.repeat(257 * 1024))).toThrowError(
      'exceeds 256 KiB',
    );
    const chord = '%%HH chord 0 4 C 3\n';
    expect(() => parseAbc(`M:0/4\nK:C\n${chord}C\n`)).toThrowError(
      'Invalid ABC meter',
    );
    expect(() => parseAbc(`L:0/4\nK:C\n${chord}C\n`)).toThrowError(
      'Invalid ABC unit length',
    );
    expect(() => parseAbc(`K:C\n${chord}Q\n`)).toThrowError('Invalid ABC note');
    expect(() => parseAbc(`K:C\n${chord}C1/x\n`)).toThrowError(
      'Invalid ABC duration',
    );
    expect(() => parseAbc(`K:Q\n${chord}C\n`)).toThrowError(
      'Unsupported ABC key signature',
    );
    expect(() =>
      exportAbc({
        ...score(),
        melody: [
          {
            kind: 'note',
            pitch: createSpelledPitch({
              letter: 'C',
              accidental: 0,
              octave: 7,
            }),
            start: createExactTime(0, 1),
            duration: createExactTime(1, 1),
          },
        ],
      }),
    ).toThrowError('ABC pitch octave must be 2 through 6');
  });
});
