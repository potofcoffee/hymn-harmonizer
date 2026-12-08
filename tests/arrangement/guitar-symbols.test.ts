import { describe, expect, it } from 'vitest';
import { realizeGuitarSymbols } from '../../src/arrangement/guitar-symbols.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});
const note = (
  letter: string,
  accidental: number,
  octave: number,
  start: number,
  denominator = 1,
) => ({
  kind: 'note',
  pitch: { letter, accidental, octave },
  start: time(start, denominator),
  duration: time(1),
});
const chord = (
  letter: string,
  quality: string,
  start: number,
  duration: number,
  accidental = 0,
) => ({
  root: { letter, accidental, octave: 3 },
  quality,
  start: time(start),
  duration: time(duration),
});

describe('supplied-chord guitar symbols', () => {
  it('preserves melody and caller chords with exact timing and spelling', () => {
    const input = {
      melody: [
        note('D', -1, 4, 0),
        { kind: 'rest', start: time(1), duration: time(1, 2) },
        note('C', 1, 4, 3, 2),
      ],
      chords: [chord('C', 'major', 0, 1), chord('A', 'minor', 1, 1, 0)],
    };
    const result = realizeGuitarSymbols(input);

    expect(result.melody).toMatchObject(input.melody);
    expect(result.guitarSymbols).toEqual([
      { symbol: 'C', start: time(0), duration: time(1) },
      { symbol: 'Am', start: time(1), duration: time(1) },
    ]);
    expect(result.guitarSymbols[0]?.start).toEqual({
      numerator: 0,
      denominator: 1,
    });
  });

  it('renders every supported chord quality without rewriting enharmonic roots', () => {
    const result = realizeGuitarSymbols({
      melody: [
        note('C', 0, 4, 0),
        note('D', 0, 4, 1),
        note('E', 0, 4, 2),
        note('F', 0, 4, 3),
        note('G', 0, 4, 4),
        note('A', 0, 4, 5),
        note('C', 0, 4, 6),
        note('G', 0, 4, 7),
        note('A', 0, 4, 8),
        note('B', 0, 4, 9),
        note('B', 0, 4, 10),
      ],
      chords: [
        chord('B', 'major', 0, 1, -1),
        chord('A', 'minor', 1, 1),
        chord('B', 'diminished', 2, 1),
        chord('C', 'augmented', 3, 1),
        chord('D', 'sus2', 4, 1),
        chord('E', 'sus4', 5, 1),
        chord('C', 'major-seventh', 6, 1),
        chord('G', 'dominant-seventh', 7, 1),
        chord('A', 'minor-seventh', 8, 1),
        chord('B', 'diminished-seventh', 9, 1),
        chord('B', 'half-diminished-seventh', 10, 1),
      ],
    });

    expect(result.guitarSymbols.map(({ symbol }) => symbol)).toEqual([
      'Bb',
      'Am',
      'Bdim',
      'Caug',
      'Dsus2',
      'Esus4',
      'Cmaj7',
      'G7',
      'Am7',
      'Bdim7',
      'Bm7b5',
    ]);
  });

  it('returns deterministic classification counts, fit score, and other-tone diagnostics', () => {
    const input = {
      melody: [
        note('C', 0, 4, 0),
        note('D', 0, 4, 1),
        note('E', 0, 4, 2),
        note('G', 0, 4, 3),
        note('F', 1, 4, 4),
      ],
      chords: [chord('C', 'major', 0, 5)],
    };
    const result = realizeGuitarSymbols(input);

    expect(result.score).toEqual({
      chordToneCount: 3,
      passingToneCount: 1,
      neighborToneCount: 0,
      otherToneCount: 1,
      fitScore: 75,
    });
    expect(result.diagnostics).toEqual([
      {
        code: 'OTHER_NON_CHORD_TONE',
        eventIndex: 4,
        chordIndex: 0,
        pitch: { letter: 'F', accidental: 1, octave: 4 },
      },
    ]);
    expect(realizeGuitarSymbols(input)).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('rejects uncovered note onsets while allowing chord gaps over rests', () => {
    expect(() =>
      realizeGuitarSymbols({
        melody: [note('C', 0, 4, 0), note('D', 0, 4, 2)],
        chords: [chord('C', 'major', 0, 1), chord('G', 'major', 3, 1)],
      }),
    ).toThrowError('No chord covers sounding note onset');

    expect(
      realizeGuitarSymbols({
        melody: [
          note('C', 0, 4, 0),
          { kind: 'rest', start: time(1), duration: time(1) },
          note('D', 0, 4, 2),
        ],
        chords: [chord('C', 'major', 0, 1), chord('G', 'major', 2, 1)],
      }).guitarSymbols.map(({ symbol }) => symbol),
    ).toEqual(['C', 'G']);
  });
});
