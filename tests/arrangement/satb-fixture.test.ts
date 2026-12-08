import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pitchClass, pitchHeight } from '../../src/core/pitch.js';
import { validateRecord } from '../../src/core/validation.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import { generateProgressions } from '../../src/harmony/progression-search.js';
import { SATB_PROFILES } from '../../src/profiles/satb-profiles.js';
import { harmonizeSATB } from '../../src/arrangement/satb.js';

function loadFixture(): {
  readonly provenance: unknown;
  readonly input: unknown;
} {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL('../fixtures/m4-original-satb.json', import.meta.url),
      'utf8',
    ),
  );
  const fixture = validateRecord(raw, ['provenance', 'input']);
  return { provenance: fixture.provenance, input: fixture.input };
}

describe('M4 original SATB fixture', () => {
  it('records original CC0 provenance and an automated-invariant evaluation', () => {
    const provenance = validateRecord(loadFixture().provenance, [
      'title',
      'creator',
      'license',
      'modifications',
      'evaluation',
    ]);
    expect(provenance.license).toBe('CC0-1.0');
    expect(provenance.evaluation).toContain('not musician-reviewed');
  });

  it('harmonizes the fixture with fixed soprano, exact timing and legal voices', () => {
    const { input } = loadFixture();
    const result = harmonizeSATB(input);
    expect(result.status).toBe('success');
    expect(result.candidates.length).toBeGreaterThanOrEqual(3);
    expect(result.melody).toMatchObject(
      (input as { readonly melody: object }).melody,
    );

    const sourceChords = validateRecord(input, ['chords'])
      .chords as readonly unknown[];
    for (const candidate of result.candidates) {
      expect(candidate.events.map((event) => event.start)).toEqual(
        sourceChords.map((chord) => validateRecord(chord, ['start']).start),
      );
      expect(candidate.events.map((event) => event.duration)).toEqual(
        sourceChords.map(
          (chord) => validateRecord(chord, ['duration']).duration,
        ),
      );
      for (const event of candidate.events) {
        const sourceNote = result.melody.find(
          (melodyEvent) =>
            melodyEvent.start.numerator === event.start.numerator &&
            melodyEvent.start.denominator === event.start.denominator,
        );
        expect(sourceNote).toBeDefined();
        if (sourceNote !== undefined && 'pitch' in sourceNote) {
          expect(event.soprano).toEqual(sourceNote.pitch);
        }
        const tones = CHORD_INTERVALS[event.chord.quality].map(
          (interval) => (pitchClass(event.chord.root) + interval) % 12,
        );
        for (const voice of ['soprano', 'alto', 'tenor', 'bass'] as const) {
          expect(tones).toContain(pitchClass(event[voice]));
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
        for (const voice of ['alto', 'tenor', 'bass'] as const) {
          const limits = SATB_PROFILES.traditional.ranges[voice];
          expect(
            heights[['soprano', 'alto', 'tenor', 'bass'].indexOf(voice)],
          ).toBeGreaterThanOrEqual(pitchHeight(limits.low));
          expect(
            heights[['soprano', 'alto', 'tenor', 'bass'].indexOf(voice)],
          ).toBeLessThanOrEqual(pitchHeight(limits.high));
        }
      }
      for (let index = 1; index < candidate.events.length; index += 1) {
        const previous = candidate.events[index - 1];
        const current = candidate.events[index];
        if (previous === undefined || current === undefined) {
          continue;
        }
        for (const [left, right] of [
          ['soprano', 'alto'],
          ['soprano', 'tenor'],
          ['soprano', 'bass'],
          ['alto', 'tenor'],
          ['alto', 'bass'],
          ['tenor', 'bass'],
        ] as const) {
          const oldInterval =
            Math.abs(
              Number(
                pitchHeight(previous[left]) - pitchHeight(previous[right]),
              ),
            ) % 12;
          const newInterval =
            Math.abs(
              Number(pitchHeight(current[left]) - pitchHeight(current[right])),
            ) % 12;
          const leftMoves =
            pitchHeight(current[left]) - pitchHeight(previous[left]);
          const rightMoves =
            pitchHeight(current[right]) - pitchHeight(previous[right]);
          const sameDirection =
            (leftMoves > 0n && rightMoves > 0n) ||
            (leftMoves < 0n && rightMoves < 0n);
          const perfect =
            oldInterval === newInterval &&
            (oldInterval === 0 || oldInterval === 7);
          expect(perfect && sameDirection).toBe(false);
        }
      }
    }
    expect(harmonizeSATB(input)).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('accepts an automatically generated progression as fixed harmony', () => {
    const { input } = loadFixture();
    const melody = (input as { readonly melody: unknown }).melody;
    const generated = generateProgressions({
      melody,
      keyHint: {
        tonic: { letter: 'C', accidental: 0, octave: 4 },
        mode: 'major',
      },
    });
    expect(generated.status).toBe('success');
    const progression = generated.candidates[0];
    expect(progression).toBeDefined();
    if (progression === undefined) {
      return;
    }
    const arranged = harmonizeSATB({ melody, chords: progression.chords });
    expect(arranged.status).toBe('success');
    expect(arranged.candidates.length).toBeGreaterThan(0);
  });
});
