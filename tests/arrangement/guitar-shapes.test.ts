import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import type { ChordQuality } from '../../src/harmony/chord.js';
import {
  DEFAULT_SHAPE_CONSTRAINTS,
  GUITAR_WEIGHTS,
  STANDARD_TUNING,
  generateGuitarShapes,
  generateShapesForPitchClass,
  guitarTransitionCost,
  parseShapeConstraints,
  shapeSoundingPitchClasses,
} from '../../src/arrangement/guitar-shapes.js';

const QUALITIES: readonly ChordQuality[] = [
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
];

describe('standard-tuning guitar voicing library', () => {
  it('exposes frozen low-to-high standard tuning with spelled pitches', () => {
    expect(
      STANDARD_TUNING.openPitches.map((pitch) => pitchToString(pitch)),
    ).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(Object.isFrozen(STANDARD_TUNING)).toBe(true);
  });

  it('generates only physically playable shapes that sound the requested chord', () => {
    for (const quality of QUALITIES) {
      const shapes = generateShapesForPitchClass(0, quality);
      expect(shapes.length, `${quality} shapes`).toBeGreaterThan(0);
      const chordTones = new Set(
        CHORD_INTERVALS[quality].map((interval) => (0 + interval) % 12),
      );
      for (const shape of shapes) {
        expect(shape.frets).toHaveLength(6);
        expect(shape.frets.every((fret) => fret === -1 || fret >= 0)).toBe(
          true,
        );
        expect(shape.span).toBeLessThanOrEqual(
          DEFAULT_SHAPE_CONSTRAINTS.maxSpan,
        );
        expect(shape.frettedFretCount).toBeLessThanOrEqual(
          DEFAULT_SHAPE_CONSTRAINTS.maxFingers,
        );
        expect(
          shape.frets.filter((fret) => fret >= 0).length,
        ).toBeGreaterThanOrEqual(DEFAULT_SHAPE_CONSTRAINTS.minPlayedStrings);
        const sounding = shapeSoundingPitchClasses(shape, 0);
        expect(sounding.every((pc) => pc === null || chordTones.has(pc))).toBe(
          true,
        );
        expect(sounding.includes(0)).toBe(true);
        expect(shape.cost).toBeGreaterThanOrEqual(0);
      }
      for (let index = 1; index < shapes.length; index += 1) {
        expect(shapes[index - 1]?.cost).toBeLessThanOrEqual(
          shapes[index]?.cost ?? 0,
        );
      }
    }
  });

  it('generates a shape for every pitch class and supported quality', () => {
    for (let rootPitchClass = 0; rootPitchClass < 12; rootPitchClass += 1) {
      for (const quality of QUALITIES) {
        expect(
          generateShapesForPitchClass(rootPitchClass, quality).length,
          `${rootPitchClass} ${quality}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('contains familiar open shapes and spells the root by pitch class', () => {
    const cMajor = generateGuitarShapes({
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      quality: 'major',
    });
    const patterns = cMajor.map((shape) => shape.frets.join(','));
    expect(patterns).toContain('-1,3,2,0,1,0');
    expect(patterns).toContain('3,3,2,0,1,0');
    expect(patterns).toContain('-1,3,5,5,5,3');
    expect(cMajor[0]?.rootPitchClass).toBe(0);
  });

  it('applies hard physical limits from explicit constraints', () => {
    const base = {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      quality: 'major' as const,
    };
    const short = generateGuitarShapes({
      ...base,
      constraints: { maxFret: 2, maxSpan: 2, maxFingers: 2 },
    });
    expect(short.length).toBeGreaterThan(0);
    for (const shape of short) {
      expect(shape.frets.every((fret) => fret <= 2)).toBe(true);
      expect(shape.span).toBeLessThanOrEqual(2);
      expect(shape.frettedFretCount).toBeLessThanOrEqual(2);
    }

    const allStrings = generateGuitarShapes({
      ...base,
      constraints: { minPlayedStrings: 6 },
    });
    expect(allStrings.every((shape) => shape.mutedStringCount === 0)).toBe(
      true,
    );

    expect(
      generateGuitarShapes({
        ...base,
        constraints: { maxFret: 0, minPlayedStrings: 3 },
      }),
    ).toEqual([]);
  });

  it('validates shape input and rejects out-of-range constraints', () => {
    const root = { letter: 'C', accidental: 0, octave: 4 };
    expect(() => generateGuitarShapes(null)).toThrowError(
      'Expected a plain object',
    );
    expect(() => generateGuitarShapes({ quality: 'major' })).toThrowError(
      'Missing required field: root',
    );
    expect(() =>
      generateGuitarShapes({ root, quality: 'seventh' }),
    ).toThrowError('Unsupported chord quality');
    expect(() =>
      generateGuitarShapes({
        root: { letter: 'H', accidental: 0, octave: 4 },
        quality: 'major',
      }),
    ).toThrowError('Invalid spelled pitch');
    for (const constraints of [
      { maxFret: 13 },
      { maxSpan: 7 },
      { maxFingers: 5 },
      { minPlayedStrings: 7 },
      { maxFret: 'high' },
    ]) {
      expect(() =>
        generateGuitarShapes({ root, quality: 'major', constraints }),
      ).toThrowError(/must be an integer from/);
    }
    expect(parseShapeConstraints(undefined)).toEqual(DEFAULT_SHAPE_CONSTRAINTS);
  });

  it('computes sounding pitch classes relative to a capo', () => {
    const shape = generateShapesForPitchClass(0, 'major').find(
      (candidate) => candidate.frets.join(',') === '-1,3,2,0,1,0',
    );
    expect(shape).toBeDefined();
    if (shape === undefined) {
      return;
    }
    expect(shapeSoundingPitchClasses(shape, 0)).toEqual([null, 0, 4, 7, 0, 4]);
    expect(shapeSoundingPitchClasses(shape, 3)).toEqual([null, 3, 7, 10, 3, 7]);
  });

  it('scores fret movement and position shifts deterministically', () => {
    expect(guitarTransitionCost([0, 2, 2, 1, 0, 0], [0, 2, 2, 1, 0, 0])).toBe(
      0,
    );
    expect(guitarTransitionCost([0, 2, 2, 1, 0, 0], [0, 3, 3, 2, 0, 0])).toBe(
      3 * GUITAR_WEIGHTS.transitionFretMove,
    );
    expect(guitarTransitionCost([0, 2, 2, 1, 0, 0], [4, 7, 7, 5, 5, 5])).toBe(
      28 + GUITAR_WEIGHTS.transitionPositionShift,
    );
  });

  it('returns frozen, repeatable, serializable shapes', () => {
    const input = {
      root: createSpelledPitch({ letter: 'F', accidental: 0, octave: 3 }),
      quality: 'dominant-seventh' as const,
    };
    const first = generateGuitarShapes(input);
    const second = generateGuitarShapes(input);
    expect(first).toEqual(second);
    expect(first[0]).toEqual(JSON.parse(JSON.stringify(first[0])));
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first[0])).toBe(true);
  });
});

function pitchToString(pitch: ReturnType<typeof createSpelledPitch>): string {
  const accidental =
    pitch.accidental < 0
      ? 'b'.repeat(-pitch.accidental)
      : '#'.repeat(pitch.accidental);
  return `${pitch.letter}${accidental}${pitch.octave}`;
}
