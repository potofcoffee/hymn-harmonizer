import { describe, expect, it } from 'vitest';
import { HARMONIC_PROFILES } from '../../src/profiles/harmonic-profiles.js';
import {
  generateStyledProgressions,
  type StyledProgressionResult,
} from '../../src/harmony/styled-progression-search.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const note = (letter: string, start: number) => ({
  kind: 'note',
  pitch: { letter, accidental: 0, octave: 4 },
  start: time(start),
  duration: time(1),
});

const melody = () => [
  note('C', 0),
  note('G', 1),
  note('A', 2),
  note('F', 3),
  note('G', 4),
  note('C', 5),
];

const hint = (letter: string, mode: string) => ({
  tonic: { letter, accidental: 0, octave: 4 },
  mode,
});

const pin = (
  letter: string,
  accidental: number,
  quality: string,
  start: number,
) => ({
  at: time(start),
  root: { letter, accidental, octave: 3 },
  quality,
});

function success(
  input: unknown,
): Extract<StyledProgressionResult, { status: 'success' }> {
  const result = generateStyledProgressions(input);
  if (result.status !== 'success') {
    throw new Error(`Expected success: ${JSON.stringify(result.diagnostics)}`);
  }
  return result;
}

describe('styled progression search', () => {
  it('uses modal diatonic vocabulary without a raised leading tone', () => {
    const input = {
      melody: melody(),
      profile: 'modal',
      keyHint: hint('D', 'dorian'),
      pinnedChords: [pin('G', 0, 'major', 0)],
    };
    expect(success(input).candidates.length).toBeGreaterThan(0);
    const naturalMinor = generateStyledProgressions({
      ...input,
      keyHint: hint('D', 'aeolian'),
    });
    expect(naturalMinor.status).toBe('unsatisfiable');
    expect(naturalMinor.diagnostics[0]?.profile).toBe('modal');
  });

  it('allows a raised minor leading tone in the diatonic profile', () => {
    const input = {
      melody: melody(),
      keyHint: hint('A', 'aeolian'),
      pinnedChords: [pin('E', 0, 'major', 0)],
    };
    expect(
      success({ ...input, profile: 'diatonic' }).candidates.length,
    ).toBeGreaterThan(0);
    expect(
      generateStyledProgressions({ ...input, profile: 'modal' }).status,
    ).toBe('unsatisfiable');
  });

  it('adds diatonic sevenths and secondary dominants in the romantic profile', () => {
    const result = success({ melody: melody(), profile: 'romantic' });
    expect(
      result.candidates.some((candidate) =>
        candidate.chords.some((chord) => chord.quality.includes('seventh')),
      ),
    ).toBe(true);
    expect(
      result.candidates.some((candidate) =>
        candidate.degrees.some((degree) => degree.startsWith('V/')),
      ),
    ).toBe(true);
    expect(HARMONIC_PROFILES.romantic.useSecondaryDominants).toBe(true);

    const secondaryPin = pin('F', 1, 'dominant-seventh', 0);
    expect(
      success({
        melody: melody(),
        profile: 'romantic',
        keyHint: hint('D', 'dorian'),
        pinnedChords: [secondaryPin],
      }).candidates.length,
    ).toBeGreaterThan(0);
    expect(
      generateStyledProgressions({
        melody: melody(),
        profile: 'modal',
        keyHint: hint('D', 'dorian'),
        pinnedChords: [secondaryPin],
      }).status,
    ).toBe('unsatisfiable');
  });

  it('applies documented loop and cadence bonuses', () => {
    const pop = success({
      melody: melody(),
      profile: 'pop-worship',
      keyHint: hint('C', 'ionian'),
    });
    expect(
      pop.candidates.some((candidate) => candidate.score.styleBonus > 0),
    ).toBe(true);
    expect(pop.candidates[0]?.score.styleBonus).toBeGreaterThanOrEqual(0);

    const baroque = success({
      melody: melody(),
      profile: 'baroque',
      keyHint: hint('C', 'ionian'),
    });
    expect(baroque.candidates[0]?.score.styleBonus).toBeGreaterThan(0);
    expect(
      baroque.candidates.some((candidate) =>
        candidate.degrees.at(-1)?.startsWith('I'),
      ),
    ).toBe(true);
  });

  it('preserves exact chord timing and exposes decomposed scores', () => {
    const result = success({ melody: melody(), profile: 'modal' });
    for (const candidate of result.candidates) {
      const starts = candidate.chords.map((chord) => chord.start.numerator);
      expect(starts[0]).toBe(0);
      expect(starts.at(-1)).toBeLessThanOrEqual(5);
      expect(
        starts.every(
          (value, index) => index === 0 || value > (starts[index - 1] ?? 0),
        ),
      ).toBe(true);
      const final = candidate.chords.at(-1);
      expect(
        final === undefined
          ? 0
          : final.start.numerator + final.duration.numerator,
      ).toBe(6);
      expect(
        candidate.chords.every((chord) => chord.duration.numerator > 0),
      ).toBe(true);
      const { total, ...parts } = candidate.score;
      expect(total).toBe(
        parts.melodyFit + parts.styleBonus + parts.changePenalty + parts.keyFit,
      );
      expect(candidate.score.styleBonus).toBeLessThanOrEqual(8);
    }
  });

  it('returns deterministic, frozen, serializable results', () => {
    const input = { melody: melody(), profile: 'baroque' };
    const first: StyledProgressionResult = generateStyledProgressions(input);
    expect(generateStyledProgressions(input)).toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(first.candidates[0]?.key.scale).toHaveLength(7);
  });

  it('rejects invalid profiles, bounds, pins and contradictory constraints', () => {
    expect(() =>
      generateStyledProgressions({ melody: melody(), profile: 'jazz' }),
    ).toThrowError('Harmonic profile must be');
    expect(() =>
      generateStyledProgressions({
        melody: melody(),
        options: { beamWidth: 65 },
      }),
    ).toThrowError('beamWidth must be an integer from 1 through 64');
    expect(() =>
      generateStyledProgressions({
        melody: melody(),
        harmonicChangePoints: [time(99)],
      }),
    ).toThrowError('Harmonic change point must match a sounding note onset');
    const contradictory = generateStyledProgressions({
      melody: melody(),
      keyHint: hint('C', 'ionian'),
      pinnedChords: [pin('C', 0, 'major', 0), pin('G', 0, 'major', 0)],
    });
    expect(contradictory.status).toBe('unsatisfiable');
    expect(contradictory.diagnostics[0]?.pinnedChordCount).toBe(2);
    expect(contradictory.diagnostics[0]?.keyHintApplied).toBe(true);
  });
});
