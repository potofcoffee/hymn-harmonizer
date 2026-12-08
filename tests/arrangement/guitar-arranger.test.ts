import { describe, expect, it } from 'vitest';
import { pitchClass } from '../../src/core/pitch.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import { GUITAR_WEIGHTS } from '../../src/arrangement/guitar-shapes.js';
import { shapeSoundingPitchClasses } from '../../src/arrangement/guitar-shapes.js';
import { formatPitchClassChordLabel } from '../../src/arrangement/guitar-labels.js';
import { arrangeGuitar } from '../../src/arrangement/guitar-arranger.js';
import type {
  GuitarArrangementResult,
  GuitarArrangementSuccess,
} from '../../src/arrangement/guitar-arranger.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const note = (
  letter: string,
  accidental: number,
  octave: number,
  start: number,
  duration = 1,
) => ({
  kind: 'note',
  pitch: { letter, accidental, octave },
  start: time(start),
  duration: time(duration),
});

const chord = (
  letter: string,
  accidental: number,
  octave: number,
  start: number,
  duration: number,
  quality = 'major',
) => ({
  root: { letter, accidental, octave },
  quality,
  start: time(start),
  duration: time(duration),
});

const simpleInput = () => ({
  melody: [note('C', 0, 4, 0), note('E', 0, 4, 1), note('G', 0, 4, 2)],
  chords: [chord('C', 0, 3, 0, 3)],
});

function success(input: unknown): GuitarArrangementSuccess {
  const result = arrangeGuitar(input);
  if (result.status !== 'success') {
    throw new Error(
      `Expected success, got ${JSON.stringify(result.diagnostics)}`,
    );
  }
  return result;
}

describe('guitar arrangement', () => {
  it('realizes a supplied chord as a playable shape with exact timing', () => {
    const input = simpleInput();
    const result = success(input);

    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.diagnostics).toEqual([]);
    expect(result.melody).toMatchObject(input.melody);
    for (const candidate of result.candidates) {
      expect(candidate.events).toHaveLength(1);
      const event = candidate.events[0];
      expect(event).toBeDefined();
      if (event === undefined) {
        continue;
      }
      expect(event.start).toEqual(time(0));
      expect(event.duration).toEqual(time(3));
      expect(event.sounding).toEqual(input.chords[0]);
      expect(event.soundingLabel).toBe('C');
      expect(event.shapeLabel).toBe(
        formatPitchClassChordLabel(
          pitchClass(event.writtenRoot),
          event.sounding.quality,
          'international',
        ),
      );
      expect(event.shape.frets).toHaveLength(6);
      expect(candidate.score.total).toBeGreaterThanOrEqual(0);
      expect(candidate.score.capoPenalty).toBe(
        candidate.capo * GUITAR_WEIGHTS.capoPerFret,
      );
    }
  });

  it('preserves sounding harmony for every capo and shape', () => {
    const input = {
      melody: [
        note('C', 0, 4, 0),
        note('E', 0, 4, 1),
        note('G', 0, 4, 2),
        note('D', 0, 4, 3),
        note('G', 0, 4, 4),
      ],
      chords: [chord('C', 0, 3, 0, 2), chord('G', 0, 2, 2, 3)],
    };
    const result = success(input);
    expect(result.candidates.length).toBeGreaterThan(1);
    for (const candidate of result.candidates) {
      for (const event of candidate.events) {
        const rootPitchClass = pitchClass(event.sounding.root);
        const tones = new Set(
          CHORD_INTERVALS[event.sounding.quality].map(
            (interval) => (rootPitchClass + interval) % 12,
          ),
        );
        expect((pitchClass(event.writtenRoot) + candidate.capo) % 12).toBe(
          rootPitchClass,
        );
        const sounding = shapeSoundingPitchClasses(event.shape, candidate.capo);
        expect(sounding.every((pc) => pc === null || tones.has(pc))).toBe(true);
        expect(sounding.includes(rootPitchClass)).toBe(true);
      }
    }
  });

  it('optimizes a multi-chord sequence without changing chord timings', () => {
    const input = {
      melody: [
        note('C', 0, 4, 0),
        note('D', 0, 4, 1),
        note('E', 0, 4, 2),
        note('F', 0, 4, 3),
      ],
      chords: [
        chord('C', 0, 3, 0, 1),
        chord('G', 0, 2, 1, 1),
        chord('A', 0, 3, 2, 1, 'minor'),
        chord('F', 0, 3, 3, 1),
      ],
    };
    const result = success(input);
    const first = result.candidates[0];
    expect(first?.events.map((event) => event.start)).toEqual([
      time(0),
      time(1),
      time(2),
      time(3),
    ]);
    expect(first?.events.map((event) => event.soundingLabel)).toEqual([
      'C',
      'G',
      'Am',
      'F',
    ]);
    for (let index = 1; index < result.candidates.length; index += 1) {
      expect(result.candidates[index - 1]?.score.total).toBeLessThanOrEqual(
        result.candidates[index]?.score.total ?? Number.NEGATIVE_INFINITY,
      );
    }
    expect(result.search.statesExpanded).toBeGreaterThan(0);
    expect(result.search.statesPruned).toBeGreaterThan(0);
  });

  it('honors a fixed capo and German spelling without changing sounding pitch', () => {
    const result = success({
      ...simpleInput(),
      capo: 3,
      notation: 'german',
      chords: [chord('B', -1, 3, 0, 3)],
    });
    for (const candidate of result.candidates) {
      expect(candidate.capo).toBe(3);
      expect(candidate.notation).toBe('german');
      const event = candidate.events[0];
      expect(event).toBeDefined();
      if (event === undefined) {
        continue;
      }
      expect(event.soundingLabel).toBe('B');
      expect(pitchClass(event.writtenRoot)).toBe(
        (pitchClass(event.sounding.root) - 3 + 12) % 12,
      );
    }
  });

  it('merges only contiguous identical chords when simplification is enabled', () => {
    const input = {
      ...simpleInput(),
      chords: [chord('C', 0, 3, 0, 1), chord('C', 0, 3, 1, 2)],
    };
    expect(success(input).candidates[0]?.events).toHaveLength(1);
    expect(success(input).candidates[0]?.events[0]?.duration).toEqual(time(3));
    expect(
      success({ ...input, simplifyRepeatedChords: false }).candidates[0]
        ?.events,
    ).toHaveLength(2);
  });

  it('returns structured unsatisfiable diagnostics for unplayable hard constraints', () => {
    const result = arrangeGuitar({
      ...simpleInput(),
      options: { maxCapo: 0 },
      constraints: { maxFret: 0, minPlayedStrings: 3 },
    });
    expect(result.status).toBe('unsatisfiable');
    expect(result.candidates).toEqual([]);
    expect(result.melody).toMatchObject(simpleInput().melody);
    expect(result.diagnostics[0]?.code).toBe('NO_PLAYABLE_SHAPE');
    expect(result.diagnostics[0]?.chordIndex).toBe(0);
    expect(result.diagnostics[0]?.profile).toBe('standard');

    const fixed = arrangeGuitar({
      ...simpleInput(),
      capo: 0,
      constraints: { maxFret: 0, minPlayedStrings: 3 },
    });
    expect(fixed.status).toBe('unsatisfiable');
    expect(fixed.diagnostics[0]?.code).toBe('NO_SHAPE_FOR_FIXED_CAPO');
    expect(fixed.diagnostics[0]?.capo).toBe(0);
  });

  it('rejects invalid input, bounds, and uncovered note onsets', () => {
    expect(() => arrangeGuitar({ melody: [] })).toThrowError(
      'Missing required field: chords',
    );
    expect(() =>
      arrangeGuitar({ ...simpleInput(), profile: 'virtuoso' }),
    ).toThrowError('Profile must be simple, standard or advanced');
    expect(() =>
      arrangeGuitar({ ...simpleInput(), notation: 'french' }),
    ).toThrowError('Notation must be international or german');
    expect(() => arrangeGuitar({ ...simpleInput(), capo: 13 })).toThrowError(
      'capo must be an integer from 0 through 12',
    );
    expect(() =>
      arrangeGuitar({ ...simpleInput(), options: { beamWidth: 33 } }),
    ).toThrowError('beamWidth must be an integer from 1 through 32');
    expect(() =>
      arrangeGuitar({
        ...simpleInput(),
        simplifyRepeatedChords: 'yes',
      }),
    ).toThrowError('simplifyRepeatedChords must be a boolean');
    expect(() =>
      arrangeGuitar({
        melody: [note('C', 0, 4, 0), note('D', 0, 4, 5)],
        chords: [chord('C', 0, 3, 0, 1)],
      }),
    ).toThrowError('No chord covers sounding note onset');
  });

  it('returns deterministic, frozen, serializable results', () => {
    const input = {
      melody: [
        note('C', 0, 4, 0),
        note('G', 0, 4, 1),
        note('E', 0, 4, 2),
        note('G', 0, 4, 3),
      ],
      chords: [chord('C', 0, 3, 0, 2), chord('G', 0, 2, 2, 2)],
      profile: 'simple' as const,
      notation: 'german' as const,
    };
    const first: GuitarArrangementResult = arrangeGuitar(input);
    const second = arrangeGuitar(input);
    expect(first).toEqual(second);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(success(input).candidates)).toBe(true);
  });
});
