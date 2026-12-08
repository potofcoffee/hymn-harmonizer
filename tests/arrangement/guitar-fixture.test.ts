import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrangeGuitar } from '../../src/arrangement/guitar-arranger.js';
import { shapeSoundingPitchClasses } from '../../src/arrangement/guitar-shapes.js';
import { pitchClass } from '../../src/core/pitch.js';
import { generateProgressions } from '../../src/harmony/progression-search.js';
import { validateRecord } from '../../src/core/validation.js';

function loadFixture(): {
  readonly provenance: unknown;
  readonly input: unknown;
} {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL('../fixtures/m3-original-guitar.json', import.meta.url),
      'utf8',
    ),
  );
  const fixture = validateRecord(raw, ['provenance', 'input']);
  return { provenance: fixture.provenance, input: fixture.input };
}

describe('M3 original guitar fixture', () => {
  it('documents original CC0 provenance and an automated-invariant evaluation', () => {
    const provenance = validateRecord(loadFixture().provenance, [
      'title',
      'creator',
      'license',
      'modifications',
      'evaluation',
    ]);
    expect(provenance.license).toBe('CC0-1.0');
  });

  it('realizes the fixture with playable shapes and preserved harmony and timing', () => {
    const { input } = loadFixture();
    const result = arrangeGuitar({
      ...(input as Record<string, unknown>),
      notation: 'german',
    });
    expect(result.status).toBe('success');
    expect(result.candidates.length).toBeGreaterThanOrEqual(3);
    expect(result.melody).toMatchObject(
      (input as { readonly melody: object }).melody,
    );

    const sourceChords = (input as { readonly chords: readonly unknown[] })
      .chords;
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
        const root = pitchClass(event.sounding.root);
        expect((pitchClass(event.writtenRoot) + candidate.capo) % 12).toBe(
          root,
        );
        const sounding = shapeSoundingPitchClasses(event.shape, candidate.capo);
        expect(sounding.includes(root)).toBe(true);
      }
    }
    expect(
      arrangeGuitar({
        ...(input as Record<string, unknown>),
        notation: 'german',
      }),
    ).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('accepts a generated progression as the guitar arranger input', () => {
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
    const arranged = arrangeGuitar({ melody, chords: progression.chords });
    expect(arranged.status).toBe('success');
    expect(arranged.candidates.length).toBeGreaterThan(0);
  });
});
