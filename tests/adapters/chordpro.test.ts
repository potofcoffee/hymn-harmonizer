import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import { createExactTime } from '../../src/core/time.js';
import { exportChordPro, parseChordPro } from '../../src/adapters/chordpro.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const score = () => ({
  title: 'ChordPro original',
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
      kind: 'note' as const,
      pitch: { letter: 'C', accidental: 0, octave: 5 },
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
      root: { letter: 'B', accidental: -1, octave: 2 },
      quality: 'minor-seventh',
      start: time(1),
      duration: time(2),
    },
  ],
});

describe('ChordPro adapter', () => {
  it('round-trips exact times, rests, spelling and chord metadata', () => {
    const input = score();
    const text = exportChordPro(input);
    expect(text).toContain('{title: ChordPro original}');
    expect(text).toContain('{key: F#}');
    expect(text).toContain('[Bbm7]');
    expect(parseChordPro(text)).toEqual(input);
    expect(parseChordPro(exportChordPro(parseChordPro(text)))).toEqual(input);
  });

  it('preserves enharmonic roots and double accidentals', () => {
    const input = score();
    input.chords = [
      {
        root: { letter: 'C', accidental: 1, octave: 3 },
        quality: 'diminished',
        start: time(0),
        duration: time(3),
      },
    ];
    input.melody = [
      {
        kind: 'note',
        pitch: createSpelledPitch({ letter: 'G', accidental: -2, octave: 4 }),
        start: createExactTime(0, 1),
        duration: createExactTime(1, 7),
      },
    ];
    expect(parseChordPro(exportChordPro(input)).melody[0]).toMatchObject({
      duration: time(1, 7),
      pitch: { letter: 'G', accidental: -2, octave: 4 },
    });
  });

  it('ignores comments and rejects malformed or unsupported input', () => {
    expect(parseChordPro(`# a comment\n${exportChordPro(score())}`)).toEqual(
      score(),
    );
    expect(() => parseChordPro(null)).toThrowError(
      'ChordPro input must be a string',
    );
    expect(() => parseChordPro('x'.repeat(257 * 1024))).toThrowError(
      'exceeds 256 KiB',
    );
    expect(() => parseChordPro('{tempo: 90}')).toThrowError(
      'Unsupported ChordPro directive',
    );
    expect(() => parseChordPro('{hh:note:0/1:1/1}')).toThrowError(
      'Dangling ChordPro timing directive',
    );
    expect(() => parseChordPro('C4')).toThrowError('has no timing directive');
    expect(() => parseChordPro('{hh:chord:0/1:1/1:3} C')).toThrowError(
      'must be bracketed',
    );
    expect(() =>
      parseChordPro(
        '{hh:meter:0/4}\n{hh:note:0/1:1/1} C4 {hh:chord:0/1:1/1:3} [C]',
      ),
    ).toThrowError(/numerator must be an integer/);
  });
});
