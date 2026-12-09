import { describe, expect, it } from 'vitest';
import {
  createSpelledPitch,
  pitchClass,
  pitchHeight,
  pitchToString,
  type SpelledPitch,
} from '../../src/core/pitch.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import type { ChordQuality, TimedChord } from '../../src/harmony/chord.js';
import { SATB_PROFILES } from '../../src/profiles/satb-profiles.js';
import { harmonizeSATB } from '../../src/arrangement/satb.js';
import type { SatbResult, SatbSuccess } from '../../src/arrangement/satb.js';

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
  quality: ChordQuality,
  start: number,
  duration: number,
  octave = 3,
) => ({
  root: { letter, accidental, octave },
  quality,
  start: time(start),
  duration: time(duration),
});

function basicInput() {
  return {
    melody: [
      note('E', 0, 4, 0),
      note('E', 0, 4, 1),
      note('G', 0, 4, 2),
      note('E', 0, 4, 3),
    ],
    chords: [chord('C', 0, 'major', 0, 2), chord('G', 0, 'major', 2, 2)],
    keyHint: {
      tonic: { letter: 'C', accidental: 0, octave: 4 },
      mode: 'major' as const,
    },
  };
}

function success(input: unknown): SatbSuccess {
  const result = harmonizeSATB(input);
  if (result.status !== 'success') {
    throw new Error(`Expected success: ${JSON.stringify(result.diagnostics)}`);
  }
  return result;
}

function isChordTone(pitch: SpelledPitch, chordEvent: TimedChord): boolean {
  const interval = (pitchClass(pitch) - pitchClass(chordEvent.root) + 12) % 12;
  return CHORD_INTERVALS[chordEvent.quality].includes(interval);
}

describe('SATB harmonization', () => {
  it('keeps the soprano, chord timing and four-part ordering intact', () => {
    const input = basicInput();
    const result = success(input);
    expect(result.candidates.length).toBeGreaterThan(1);
    expect(result.diagnostics).toEqual([]);
    expect(result.melody).toMatchObject(input.melody);

    for (const candidate of result.candidates) {
      expect(candidate.events).toHaveLength(2);
      expect(candidate.events.map((event) => event.start)).toEqual([
        time(0),
        time(2),
      ]);
      expect(candidate.events.map((event) => event.duration)).toEqual([
        time(2),
        time(2),
      ]);
      expect(candidate.events.map((event) => event.soprano)).toEqual([
        createSpelledPitch({ letter: 'E', accidental: 0, octave: 4 }),
        createSpelledPitch({ letter: 'G', accidental: 0, octave: 4 }),
      ]);
      for (const event of candidate.events) {
        for (const voice of ['alto', 'tenor', 'bass'] as const) {
          expect(isChordTone(event[voice], event.chord)).toBe(true);
        }
        const heights = [
          event.soprano,
          event.alto,
          event.tenor,
          event.bass,
        ].map((pitch) => pitchHeight(pitch));
        for (let index = 1; index < heights.length; index += 1) {
          expect(heights[index - 1]).toBeGreaterThanOrEqual(
            heights[index] ?? 0n,
          );
        }
      }
      expect(
        candidate.violations.every((finding) => finding.severity === 'soft'),
      ).toBe(true);
    }
  });

  it('aggregates decomposed score components into a stable total', () => {
    const result = success(basicInput());
    for (const candidate of result.candidates) {
      const { total, ...components } = candidate.score;
      const sum = Object.values(components).reduce(
        (value, component) => value + component,
        0,
      );
      expect(total).toBe(sum);
      expect(candidate.score.total).toBeGreaterThan(0);
    }
    for (let index = 1; index < result.candidates.length; index += 1) {
      expect(result.candidates[index - 1]?.score.total).toBeGreaterThanOrEqual(
        result.candidates[index]?.score.total ?? Number.NEGATIVE_INFINITY,
      );
    }
    expect(
      new Set(
        result.candidates.map((candidate) =>
          candidate.events
            .map((event) =>
              [event.soprano, event.alto, event.tenor, event.bass]
                .map((pitch) => pitchToString(pitch))
                .join('/'),
            )
            .join(';'),
        ),
      ).size,
    ).toBe(result.candidates.length);
  });

  it('respects profiles, explicit bounds and an explicit key hint', () => {
    const input = basicInput();
    for (const profile of ['simple', 'traditional', 'strict'] as const) {
      const result = harmonizeSATB({ ...input, profile });
      expect(result.status).toBe('success');
      expect(result.search.profile).toBe(profile);
    }
    const bounded = success({
      ...input,
      options: { maxCandidates: 2, beamWidth: 3 },
    });
    expect(bounded.candidates).toHaveLength(2);
    expect(bounded.search.beamWidth).toBe(3);

    const withHint = success({
      ...input,
      chords: [chord('B', -1, 'major', 0, 2), chord('E', -1, 'major', 2, 2)],
      keyHint: {
        tonic: { letter: 'B', accidental: -1, octave: 4 },
        mode: 'major',
      },
    });
    for (const candidate of withHint.candidates) {
      for (const event of candidate.events) {
        const leadingTones = [
          event.soprano,
          event.alto,
          event.tenor,
          event.bass,
        ].filter((pitch) => pitchClass(pitch) === 9);
        expect(leadingTones.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('returns structured unsatisfiable diagnostics when ranges cannot be met', () => {
    const result = harmonizeSATB({
      melody: [note('C', 0, 3, 0)],
      chords: [chord('C', 0, 'major', 0, 1)],
    });
    expect(result.status).toBe('unsatisfiable');
    expect(result.candidates).toEqual([]);
    expect(result.melody).toMatchObject([note('C', 0, 3, 0)]);
    expect(result.diagnostics[0]).toMatchObject({
      code: 'UNSATISFIABLE_CONSTRAINTS',
      rule: 'range',
      sliceIndex: 0,
      chordIndex: 0,
      profile: 'traditional',
    });
    expect(result.search.hardRejected).toBeGreaterThan(0);
  });

  it('rejects missing soprano coverage, invalid hints and out-of-range options', () => {
    expect(() =>
      harmonizeSATB({
        melody: [note('C', 0, 4, 0)],
        chords: [chord('C', 0, 'major', 0, 1), chord('G', 0, 'major', 1, 1)],
      }),
    ).toThrowError('No soprano note sounds at a chord onset');
    expect(() =>
      harmonizeSATB({
        melody: [
          { kind: 'rest', start: time(0), duration: time(1) },
          note('C', 0, 4, 1),
        ],
        chords: [chord('C', 0, 'major', 0, 1)],
      }),
    ).toThrowError('No soprano note sounds at a chord onset');
    expect(() =>
      harmonizeSATB({ ...basicInput(), profile: 'fantasy' }),
    ).toThrowError('Profile must be simple, traditional, strict or baroque');
    for (const options of [
      { beamWidth: 33 },
      { maxCandidates: 11 },
      { maxPitchCandidatesPerVoice: 17 },
      { maxCombinationsPerSlice: 8193 },
    ]) {
      expect(() => harmonizeSATB({ ...basicInput(), options })).toThrowError(
        /must be an integer from/,
      );
    }
    expect(() =>
      harmonizeSATB({
        ...basicInput(),
        keyHint: {
          tonic: { letter: 'C', accidental: 0, octave: 4 },
          mode: 'dorian',
        },
      }),
    ).toThrowError('Mode must be major or minor');
    expect(() =>
      harmonizeSATB({
        ...basicInput(),
        options: { maxCombinationsPerSlice: 1 },
      }),
    ).toThrowError('exceeds the 1-combination budget');
  });

  it('bounds the number of chord slices', () => {
    const melody = Array.from({ length: 65 }, (_, index) =>
      note('C', 0, 4, index),
    );
    const chords = Array.from({ length: 65 }, (_, index) =>
      chord('C', 0, 'major', index, 1),
    );
    expect(() => harmonizeSATB({ melody, chords })).toThrowError(
      'SATB is limited to 64 chord slices',
    );
  });

  it('returns deterministic, frozen, serializable results', () => {
    const input = basicInput();
    const first: SatbResult = harmonizeSATB(input);
    expect(harmonizeSATB(input)).toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(success(input).candidates)).toBe(true);
    expect(SATB_PROFILES.traditional.rules['parallel-perfect']).toBe('hard');
  });
});
