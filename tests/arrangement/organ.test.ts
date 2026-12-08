import { describe, expect, it } from 'vitest';
import {
  createSpelledPitch,
  pitchClass,
  pitchHeight,
  pitchToString,
} from '../../src/core/pitch.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import type { ChordQuality } from '../../src/harmony/chord.js';
import { ORGAN_PROFILES } from '../../src/profiles/organ-profiles.js';
import { arrangeOrgan } from '../../src/arrangement/organ.js';
import type { OrganResult, OrganSuccess } from '../../src/arrangement/organ.js';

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
) => ({
  root: { letter, accidental, octave: 3 },
  quality,
  start: time(start),
  duration: time(duration),
});

function basicInput() {
  return {
    melody: [note('C', 0, 4, 0), note('E', 0, 4, 1), note('G', 0, 4, 2)],
    chords: [chord('C', 0, 'major', 0, 2), chord('G', 0, 'major', 2, 2)],
  };
}

function success(input: unknown): OrganSuccess {
  const result = arrangeOrgan(input);
  if (result.status !== 'success') {
    throw new Error(`Expected success: ${JSON.stringify(result.diagnostics)}`);
  }
  return result;
}

function tones(chordEvent: {
  root: { letter: string; accidental: number; octave: number };
  quality: ChordQuality;
}): readonly number[] {
  const root = createSpelledPitch(chordEvent.root);
  return CHORD_INTERVALS[chordEvent.quality].map(
    (interval) => (pitchClass(root) + interval) % 12,
  );
}

describe('organ arrangement', () => {
  it('keeps the melody and chord timing and emits valid hand/pedal layouts', () => {
    const input = basicInput();
    const result = success(input);
    expect(result.candidates.length).toBeGreaterThan(1);
    expect(result.diagnostics).toEqual([]);
    expect(result.melody).toMatchObject(input.melody);

    for (const candidate of result.candidates) {
      expect(candidate.events.map((event) => event.start)).toEqual([
        time(0),
        time(2),
      ]);
      expect(candidate.events.map((event) => event.duration)).toEqual([
        time(2),
        time(2),
      ]);
      for (const event of candidate.events) {
        expect(event.rightHand.at(-1)).toEqual(event.melody);
        const sourceNote = input.melody.find(
          (melodyNote) => melodyNote.start.numerator === event.start.numerator,
        );
        expect(sourceNote).toBeDefined();
        if (sourceNote !== undefined) {
          expect(event.melody).toEqual(createSpelledPitch(sourceNote.pitch));
        }
        const chordTones = tones(event.chord);
        for (const hand of [event.rightHand.slice(0, -1), event.leftHand]) {
          for (const pitch of hand) {
            expect(chordTones).toContain(pitchClass(pitch));
          }
        }
        if (event.pedal !== null) {
          expect(chordTones).toContain(pitchClass(event.pedal));
          const root = pitchClass(event.chord.root);
          expect([root, (root + 7) % 12]).toContain(pitchClass(event.pedal));
        }
        const rightHeights = event.rightHand.map((pitch) =>
          Number(pitchHeight(pitch)),
        );
        const leftHeights = event.leftHand.map((pitch) =>
          Number(pitchHeight(pitch)),
        );
        expect(
          Math.max(...rightHeights) - Math.min(...rightHeights),
        ).toBeLessThanOrEqual(ORGAN_PROFILES.congregational.maxRightHandSpan);
        expect(
          Math.max(...leftHeights) - Math.min(...leftHeights),
        ).toBeLessThanOrEqual(ORGAN_PROFILES.congregational.maxLeftHandSpan);
        expect(Math.min(...rightHeights)).toBeGreaterThanOrEqual(
          Math.max(...leftHeights),
        );
      }
      expect(
        candidate.violations.every((finding) => finding.severity === 'soft'),
      ).toBe(true);
    }
  });

  it('sums score components and orders candidates deterministically', () => {
    const result = success(basicInput());
    for (const candidate of result.candidates) {
      const { total, ...parts } = candidate.score;
      expect(total).toBe(
        Object.values(parts).reduce((sum, value) => sum + value, 0),
      );
    }
    for (let index = 1; index < result.candidates.length; index += 1) {
      expect(result.candidates[index - 1]?.score.total).toBeGreaterThanOrEqual(
        result.candidates[index]?.score.total ?? Number.NEGATIVE_INFINITY,
      );
    }
    const signatures = result.candidates.map((candidate) =>
      candidate.events
        .map((event) =>
          [
            ...event.rightHand,
            ...event.leftHand,
            ...(event.pedal === null ? [] : [event.pedal]),
          ]
            .map((pitch) => pitchToString(pitch))
            .join(','),
        )
        .join(';'),
    );
    expect(new Set(signatures).size).toBe(signatures.length);
  });

  it('supports manualiter without pedal and festive with richer right hand', () => {
    const manual = success({ ...basicInput(), profile: 'manualiter' });
    expect(manual.search.profile).toBe('manualiter');
    for (const candidate of manual.candidates) {
      for (const event of candidate.events) {
        expect(event.pedal).toBeNull();
      }
    }

    const festive = success({
      melody: [note('A', 0, 4, 0, 2)],
      chords: [chord('C', 0, 'major', 0, 2)],
      profile: 'festive',
    });
    expect(festive.search.profile).toBe('festive');
    expect(
      festive.candidates.some((candidate) =>
        candidate.events.some((event) => event.rightHand.length > 1),
      ),
    ).toBe(true);
    expect(
      festive.candidates.some((candidate) =>
        candidate.events.some((event) => event.pedal !== null),
      ),
    ).toBe(true);
  });

  it('returns structured unsatisfiable diagnostics for impossible ranges', () => {
    const result = arrangeOrgan({
      melody: [note('C', 0, 2, 0, 1)],
      chords: [chord('C', 0, 'major', 0, 1)],
    });
    expect(result.status).toBe('unsatisfiable');
    expect(result.candidates).toEqual([]);
    expect(result.diagnostics[0]).toMatchObject({
      code: 'UNSATISFIABLE_CONSTRAINTS',
      rule: 'range',
      sliceIndex: 0,
      chordIndex: 0,
      profile: 'congregational',
    });
    expect(result.search.hardRejected).toBeGreaterThan(0);
  });

  it('rejects invalid input, bounds and uncovered onsets', () => {
    expect(() => arrangeOrgan({ melody: [] })).toThrowError(
      'Missing required field: chords',
    );
    expect(() =>
      arrangeOrgan({
        melody: [note('C', 0, 4, 0)],
        chords: [chord('C', 0, 'major', 0, 1), chord('G', 0, 'major', 1, 1)],
      }),
    ).toThrowError('No melody note sounds at a chord onset');
    expect(() =>
      arrangeOrgan({ ...basicInput(), profile: 'baroque' }),
    ).toThrowError('Profile must be congregational, manualiter or festive');
    for (const options of [
      { beamWidth: 33 },
      { maxCandidates: 11 },
      { maxPitchCandidatesPerHand: 17 },
      { maxCombinationsPerSlice: 8193 },
    ]) {
      expect(() => arrangeOrgan({ ...basicInput(), options })).toThrowError(
        /must be an integer from/,
      );
    }
    expect(() =>
      arrangeOrgan({
        ...basicInput(),
        options: { maxCombinationsPerSlice: 1 },
      }),
    ).toThrowError('exceeds the 1-layout budget');
    expect(() =>
      arrangeOrgan({
        ...basicInput(),
        keyHint: {
          tonic: { letter: 'C', accidental: 0, octave: 4 },
          mode: 'dorian',
        },
      }),
    ).toThrowError('Mode must be major or minor');
  });

  it('bounds chord slices and returns frozen, serializable results', () => {
    const melody = Array.from({ length: 65 }, (_, index) =>
      note('C', 0, 4, index),
    );
    const chords = Array.from({ length: 65 }, (_, index) =>
      chord('C', 0, 'major', index, 1),
    );
    expect(() => arrangeOrgan({ melody, chords })).toThrowError(
      'Organ arrangement is limited to 64 chord slices',
    );

    const input = basicInput();
    const first: OrganResult = arrangeOrgan(input);
    expect(arrangeOrgan(input)).toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(success(input).candidates)).toBe(true);
  });
});
