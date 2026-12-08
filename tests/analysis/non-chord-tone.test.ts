import { describe, expect, it } from 'vitest';
import { classifyMelodyTones } from '../../src/analysis/non-chord-tone.js';
import { validateMelody } from '../../src/core/melody.js';
import { validateChordSequence } from '../../src/harmony/chord.js';

const time = (numerator: number) => ({ numerator, denominator: 1 });
const note = (
  letter: string,
  accidental: number,
  octave: number,
  start: number,
) => ({
  kind: 'note',
  pitch: { letter, accidental, octave },
  start: time(start),
  duration: time(1),
});
const chord = (
  start: number,
  duration: number,
  root = { letter: 'C', accidental: 0, octave: 3 },
) => ({
  root,
  quality: 'major',
  start: time(start),
  duration: time(duration),
});

describe('melody tone classification', () => {
  it('distinguishes chord, passing, neighbor, and other tones', () => {
    const melody = validateMelody([
      note('C', 0, 4, 0),
      note('D', 0, 4, 1),
      note('E', 0, 4, 2),
      note('G', 0, 4, 3),
      note('A', 0, 4, 4),
      note('G', 0, 4, 5),
      note('F', 1, 4, 6),
    ]);
    const result = classifyMelodyTones(
      melody,
      validateChordSequence([chord(0, 7)]),
    );

    expect(result.map(({ classification }) => classification)).toEqual([
      'chord-tone',
      'passing-tone',
      'chord-tone',
      'chord-tone',
      'neighbor-tone',
      'chord-tone',
      'other',
    ]);
    expect(result[6]).toMatchObject({ eventIndex: 6, chordIndex: 0 });
  });

  it('does not classify a motion pattern across a rest', () => {
    const melody = validateMelody([
      note('C', 0, 4, 0),
      note('D', 0, 4, 1),
      { kind: 'rest', start: time(2), duration: time(1) },
      note('E', 0, 4, 3),
    ]);

    expect(
      classifyMelodyTones(melody, validateChordSequence([chord(0, 4)])).map(
        ({ classification }) => classification,
      ),
    ).toEqual(['chord-tone', 'other', 'chord-tone']);
  });

  it('matches enharmonic chord spelling by sounding pitch class', () => {
    const result = classifyMelodyTones(
      validateMelody([note('D', -1, 4, 0)]),
      validateChordSequence([
        chord(0, 1, { letter: 'C', accidental: 1, octave: 3 }),
      ]),
    );

    expect(result[0]?.classification).toBe('chord-tone');
  });

  it('rejects a sounding note with no active chord', () => {
    const melody = validateMelody([note('C', 0, 4, 0)]);
    expect(() => classifyMelodyTones(melody, [])).toThrowError(
      'No chord covers sounding note onset',
    );
  });
});
