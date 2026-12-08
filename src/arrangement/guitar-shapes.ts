import { ValidationError } from '../core/errors.js';
import { createSpelledPitch, pitchClass } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import { validateRecord } from '../core/validation.js';
import { CHORD_INTERVALS, isChordQuality } from '../harmony/chord.js';
import type { ChordQuality } from '../harmony/chord.js';

/** A six-string tuning in low-to-high string order. */
export interface GuitarTuning {
  readonly name: string;
  readonly openPitches: readonly SpelledPitch[];
}

/** Standard guitar tuning, low E to high E. */
export const STANDARD_TUNING: GuitarTuning = Object.freeze({
  name: 'standard',
  openPitches: Object.freeze([
    createSpelledPitch({ letter: 'E', accidental: 0, octave: 2 }),
    createSpelledPitch({ letter: 'A', accidental: 0, octave: 2 }),
    createSpelledPitch({ letter: 'D', accidental: 0, octave: 3 }),
    createSpelledPitch({ letter: 'G', accidental: 0, octave: 3 }),
    createSpelledPitch({ letter: 'B', accidental: 0, octave: 3 }),
    createSpelledPitch({ letter: 'E', accidental: 0, octave: 4 }),
  ]),
});

/** A physically checked fret pattern. Frets are capo-relative: 0 is open, -1 is muted. */
export interface GuitarShape {
  readonly frets: readonly number[];
  readonly rootPitchClass: number;
  readonly quality: ChordQuality;
  readonly span: number;
  readonly frettedFretCount: number;
  readonly barredStringCount: number;
  readonly mutedStringCount: number;
  readonly cost: number;
}

/** Hard physical limits applied while generating shapes; they are never relaxed. */
export interface GuitarShapeConstraints {
  readonly maxFret: number;
  readonly maxSpan: number;
  readonly maxFingers: number;
  readonly minPlayedStrings: number;
}

/** Documented weights for shape and transition ranking. */
export const GUITAR_WEIGHTS = Object.freeze({
  shapeAverageFret: 1,
  shapeSpan: 1.5,
  shapeFrettedFrets: 2,
  shapeBarredStrings: 2.5,
  shapeMutedStrings: 0.5,
  transitionFretMove: 1,
  transitionPositionShift: 3,
  positionShiftThreshold: 3,
  capoPerFret: 1,
});

export const DEFAULT_SHAPE_CONSTRAINTS: GuitarShapeConstraints = Object.freeze({
  maxFret: 12,
  maxSpan: 4,
  maxFingers: 4,
  minPlayedStrings: 3,
});

const STRING_COUNT = 6;
const MAX_SHAPES = 256;
const MAX_ENUMERATED_SHAPES = 100_000;

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function parseBoundedInteger(
  input: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
  field: string,
  path: string,
): number {
  if (input === undefined) {
    return fallback;
  }
  if (
    typeof input !== 'number' ||
    !Number.isSafeInteger(input) ||
    input < minimum ||
    input > maximum
  ) {
    throw new ValidationError(
      `${field} must be an integer from ${minimum} through ${maximum}`,
      `${path}.${field}`,
    );
  }
  return input;
}

/** Validate optional explicit shape constraints; input bounds reject instead of truncating. */
export function parseShapeConstraints(
  input: unknown,
  path = '$',
): GuitarShapeConstraints {
  if (input === undefined) {
    return DEFAULT_SHAPE_CONSTRAINTS;
  }
  const value = validateRecord(input, [], path);
  return Object.freeze({
    maxFret: parseBoundedInteger(
      value.maxFret,
      DEFAULT_SHAPE_CONSTRAINTS.maxFret,
      0,
      12,
      'maxFret',
      path,
    ),
    maxSpan: parseBoundedInteger(
      value.maxSpan,
      DEFAULT_SHAPE_CONSTRAINTS.maxSpan,
      1,
      STRING_COUNT,
      'maxSpan',
      path,
    ),
    maxFingers: parseBoundedInteger(
      value.maxFingers,
      DEFAULT_SHAPE_CONSTRAINTS.maxFingers,
      1,
      4,
      'maxFingers',
      path,
    ),
    minPlayedStrings: parseBoundedInteger(
      value.minPlayedStrings,
      DEFAULT_SHAPE_CONSTRAINTS.minPlayedStrings,
      1,
      STRING_COUNT,
      'minPlayedStrings',
      path,
    ),
  });
}

function shapeCost(
  frets: readonly number[],
  span: number,
  frettedFretCount: number,
  barredStringCount: number,
  mutedStringCount: number,
): number {
  const played = frets.filter((fret) => fret >= 0);
  const averageFret =
    played.length === 0
      ? 0
      : played.reduce((sum, fret) => sum + fret, 0) / played.length;
  return roundScore(
    averageFret * GUITAR_WEIGHTS.shapeAverageFret +
      span * GUITAR_WEIGHTS.shapeSpan +
      frettedFretCount * GUITAR_WEIGHTS.shapeFrettedFrets +
      barredStringCount * GUITAR_WEIGHTS.shapeBarredStrings +
      mutedStringCount * GUITAR_WEIGHTS.shapeMutedStrings,
  );
}

function compareShapes(left: GuitarShape, right: GuitarShape): number {
  if (left.cost !== right.cost) {
    return left.cost - right.cost;
  }
  for (let index = 0; index < STRING_COUNT; index += 1) {
    const leftFret = left.frets[index] ?? -1;
    const rightFret = right.frets[index] ?? -1;
    if (leftFret !== rightFret) {
      return leftFret - rightFret;
    }
  }
  return left.span - right.span;
}

/** Generate every playable shape for one written root pitch class and quality. */
export function generateShapesForPitchClass(
  rootPitchClass: number,
  quality: ChordQuality,
  constraints: GuitarShapeConstraints = DEFAULT_SHAPE_CONSTRAINTS,
): readonly GuitarShape[] {
  const tones = CHORD_INTERVALS[quality];
  const toneSet = new Set(
    tones.map((interval) => (rootPitchClass + interval + 12) % 12),
  );
  const options = STANDARD_TUNING.openPitches.map((openPitch) => {
    const openPitchClass = pitchClass(openPitch);
    const choices = [-1];
    for (let fret = 0; fret <= constraints.maxFret; fret += 1) {
      if (toneSet.has((openPitchClass + fret) % 12)) {
        choices.push(fret);
      }
    }
    return Object.freeze(choices);
  });

  const shapes: GuitarShape[] = [];
  const frets: number[] = [];
  let enumerated = 0;

  function visit(
    stringIndex: number,
    playedCount: number,
    minimumPlayedFret: number | undefined,
    maximumPlayedFret: number | undefined,
    positiveFrets: ReadonlySet<number>,
    hasRoot: boolean,
  ): void {
    if (
      playedCount + (STRING_COUNT - stringIndex) <
      constraints.minPlayedStrings
    ) {
      return;
    }
    if (stringIndex === STRING_COUNT) {
      enumerated += 1;
      if (enumerated > MAX_ENUMERATED_SHAPES) {
        throw new ValidationError(
          'Shape enumeration exceeds the bounded 100000-pattern limit',
          '$.constraints',
        );
      }
      const low = minimumPlayedFret;
      const high = maximumPlayedFret;
      if (!hasRoot || low === undefined || high === undefined) {
        return;
      }
      const span = high - low;
      if (
        span > constraints.maxSpan ||
        positiveFrets.size > constraints.maxFingers
      ) {
        return;
      }
      const positiveCounts = new Map<number, number>();
      for (const fret of frets) {
        if (fret > 0) {
          positiveCounts.set(fret, (positiveCounts.get(fret) ?? 0) + 1);
        }
      }
      let barredStringCount = 0;
      for (const count of positiveCounts.values()) {
        if (count >= 2) {
          barredStringCount += 1;
        }
      }
      const mutedStringCount = STRING_COUNT - playedCount;
      shapes.push(
        Object.freeze({
          frets: Object.freeze([...frets]),
          rootPitchClass,
          quality,
          span,
          frettedFretCount: positiveFrets.size,
          barredStringCount,
          mutedStringCount,
          cost: shapeCost(
            frets,
            span,
            positiveFrets.size,
            barredStringCount,
            mutedStringCount,
          ),
        }),
      );
      return;
    }

    const stringOptions = options[stringIndex];
    if (stringOptions === undefined) {
      throw new ValidationError('Invalid guitar tuning', '$.tuning');
    }
    const openPitch = STANDARD_TUNING.openPitches[stringIndex];
    if (openPitch === undefined) {
      throw new ValidationError('Invalid guitar tuning', '$.tuning');
    }
    const openPitchClass = pitchClass(openPitch);
    for (const fret of stringOptions) {
      if (fret < 0) {
        frets.push(fret);
        visit(
          stringIndex + 1,
          playedCount,
          minimumPlayedFret,
          maximumPlayedFret,
          positiveFrets,
          hasRoot,
        );
        frets.pop();
        continue;
      }
      const nextLow =
        minimumPlayedFret === undefined
          ? fret
          : Math.min(minimumPlayedFret, fret);
      const nextHigh =
        maximumPlayedFret === undefined
          ? fret
          : Math.max(maximumPlayedFret, fret);
      if (nextHigh - nextLow > constraints.maxSpan) {
        continue;
      }
      const nextPositive =
        fret === 0 ? positiveFrets : new Set([...positiveFrets, fret]);
      if (nextPositive.size > constraints.maxFingers) {
        continue;
      }
      frets.push(fret);
      visit(
        stringIndex + 1,
        playedCount + 1,
        nextLow,
        nextHigh,
        nextPositive,
        hasRoot || (openPitchClass + fret) % 12 === rootPitchClass,
      );
      frets.pop();
    }
  }

  visit(0, 0, undefined, undefined, new Set<number>(), false);
  shapes.sort(compareShapes);
  return Object.freeze(shapes.slice(0, MAX_SHAPES));
}

/** Query the standard-tuning voicing library with caller-visible validation. */
export function generateGuitarShapes(input: unknown): readonly GuitarShape[] {
  const value = validateRecord(input, ['root', 'quality']);
  let root: SpelledPitch;
  try {
    root = createSpelledPitch(value.root);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new ValidationError(error.message, '$.root');
    }
    throw error;
  }
  if (!isChordQuality(value.quality)) {
    throw new ValidationError('Unsupported chord quality', '$.quality');
  }
  const constraints = parseShapeConstraints(value.constraints, '$.constraints');
  return generateShapesForPitchClass(
    pitchClass(root),
    value.quality,
    constraints,
  );
}

/** Sounding pitch classes produced by a shape at a capo; muted strings are null. */
export function shapeSoundingPitchClasses(
  shape: GuitarShape,
  capo: number,
): readonly (number | null)[] {
  return Object.freeze(
    shape.frets.map((fret, index) => {
      if (fret < 0) {
        return null;
      }
      const openPitch = STANDARD_TUNING.openPitches[index];
      if (openPitch === undefined) {
        throw new ValidationError('Invalid guitar tuning', '$.tuning');
      }
      return (pitchClass(openPitch) + capo + fret) % 12;
    }),
  );
}

function lowestFrettedFret(frets: readonly number[]): number | undefined {
  const positive = frets.filter((fret) => fret > 0);
  return positive.length === 0 ? undefined : Math.min(...positive);
}

/** Documented, deterministic cost of moving between two fret patterns. */
export function guitarTransitionCost(
  left: readonly number[],
  right: readonly number[],
): number {
  let cost = 0;
  for (let index = 0; index < STRING_COUNT; index += 1) {
    cost +=
      Math.abs((left[index] ?? -1) - (right[index] ?? -1)) *
      GUITAR_WEIGHTS.transitionFretMove;
  }
  const leftPosition = lowestFrettedFret(left);
  const rightPosition = lowestFrettedFret(right);
  if (
    leftPosition !== undefined &&
    rightPosition !== undefined &&
    Math.abs(leftPosition - rightPosition) >=
      GUITAR_WEIGHTS.positionShiftThreshold
  ) {
    cost += GUITAR_WEIGHTS.transitionPositionShift;
  }
  return roundScore(cost);
}
