import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrangeGuitar } from '../../src/arrangement/guitar-arranger.js';
import { arrangeOrgan } from '../../src/arrangement/organ.js';
import { harmonizeSATB } from '../../src/arrangement/satb.js';
import { analyzeModalCandidates } from '../../src/analysis/modal-analysis.js';
import { validateRecord } from '../../src/core/validation.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import { exportAbc, parseAbc } from '../../src/adapters/abc.js';
import { validateScoreDocument } from '../../src/adapters/document.js';
import {
  generateStyledProgressions,
  type StyledProgressionResult,
} from '../../src/harmony/styled-progression-search.js';
import { pitchClass } from '../../src/core/pitch.js';

function loadFixture(): {
  readonly provenance: unknown;
  readonly input: Record<string, unknown>;
} {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL('../fixtures/m7-original-modal.json', import.meta.url),
      'utf8',
    ),
  );
  const fixture = validateRecord(raw, ['provenance', 'input']);
  return {
    provenance: fixture.provenance,
    input: fixture.input as Record<string, unknown>,
  };
}

function success(
  input: unknown,
): Extract<StyledProgressionResult, { status: 'success' }> {
  const result = generateStyledProgressions(input);
  if (result.status !== 'success') {
    throw new Error(`Expected success: ${JSON.stringify(result.diagnostics)}`);
  }
  return result;
}

describe('M7 profile-compatibility fixture', () => {
  it('records original CC0 provenance and an automated, non-reviewed evaluation', () => {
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

  it('recognizes the modal key and generates diatonic modal harmony', () => {
    const { input } = loadFixture();
    const top = analyzeModalCandidates(input)[0];
    expect(top).toMatchObject({
      tonic: { letter: 'D', accidental: 0 },
      mode: 'dorian',
    });
    const result = success(input);
    expect(result.candidates.length).toBeGreaterThanOrEqual(3);
    const scaleClasses = new Set(top?.scale.map(pitchClass) ?? []);
    for (const candidate of result.candidates) {
      for (const chord of candidate.chords) {
        const chordRoot = pitchClass(chord.root);
        expect(scaleClasses).toContain(chordRoot);
        for (const interval of CHORD_INTERVALS[chord.quality]) {
          expect(scaleClasses).toContain((chordRoot + interval) % 12);
        }
      }
    }
    expect(generateStyledProgressions(input)).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('documents compatibility of all harmonic profiles with the same melody', () => {
    const { input } = loadFixture();
    for (const profile of [
      'diatonic',
      'modal',
      'romantic',
      'pop-worship',
      'baroque',
    ] as const) {
      const result = generateStyledProgressions({ ...input, profile });
      expect(result.status, profile).toBe('success');
      expect(result.search.profile).toBe(profile);
    }
  });

  it('feeds generated modal harmony through arrangers and an adapter', () => {
    const { input } = loadFixture();
    const result = success(input);
    const chords = result.candidates[0]?.chords ?? [];
    const melody = input.melody;
    expect(arrangeGuitar({ melody, chords }).status).toBe('success');
    expect(harmonizeSATB({ melody, chords, profile: 'baroque' }).status).toBe(
      'success',
    );
    expect(arrangeOrgan({ melody, chords }).status).toBe('success');

    const score = validateScoreDocument({
      title: 'Modal fixture',
      melody,
      chords,
    });
    expect(parseAbc(exportAbc(score)).chords).toEqual(chords);
  });
});
