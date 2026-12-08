import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pitchClass, pitchHeight } from '../../src/core/pitch.js';
import { validateRecord } from '../../src/core/validation.js';
import { CHORD_INTERVALS } from '../../src/harmony/chord.js';
import { generateProgressions } from '../../src/harmony/progression-search.js';
import { ORGAN_PROFILES } from '../../src/profiles/organ-profiles.js';
import { arrangeOrgan } from '../../src/arrangement/organ.js';

function loadFixture(): {
  readonly provenance: unknown;
  readonly input: unknown;
} {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL('../fixtures/m5-original-organ.json', import.meta.url),
      'utf8',
    ),
  );
  const fixture = validateRecord(raw, ['provenance', 'input']);
  return { provenance: fixture.provenance, input: fixture.input };
}

describe('M5 original organ fixture', () => {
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

  it('realizes the fixture with playable hand spans and chord-tone pedal notes', () => {
    const { input } = loadFixture();
    const result = arrangeOrgan(input);
    expect(result.status).toBe('success');
    expect(result.candidates.length).toBeGreaterThanOrEqual(3);
    expect(result.melody).toMatchObject(
      (input as { readonly melody: object }).melody,
    );

    const sourceChords = validateRecord(input, ['chords'])
      .chords as readonly unknown[];
    const profile = ORGAN_PROFILES.congregational;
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
        const chordTones = CHORD_INTERVALS[event.chord.quality].map(
          (interval) => (pitchClass(event.chord.root) + interval) % 12,
        );
        expect(event.rightHand.at(-1)).toEqual(event.melody);
        for (const hand of [event.rightHand.slice(0, -1), event.leftHand]) {
          for (const pitch of hand) {
            expect(chordTones).toContain(pitchClass(pitch));
          }
        }
        if (event.pedal !== null) {
          expect(chordTones).toContain(pitchClass(event.pedal));
          expect(pitchHeight(event.pedal)).toBeGreaterThanOrEqual(
            pitchHeight(profile.pedalRange.low),
          );
          expect(pitchHeight(event.pedal)).toBeLessThanOrEqual(
            pitchHeight(profile.pedalRange.high),
          );
        }
        for (const pitch of event.rightHand) {
          expect(pitchHeight(pitch)).toBeGreaterThanOrEqual(
            pitchHeight(profile.rightHandRange.low),
          );
          expect(pitchHeight(pitch)).toBeLessThanOrEqual(
            pitchHeight(profile.rightHandRange.high),
          );
        }
        for (const pitch of event.leftHand) {
          expect(pitchHeight(pitch)).toBeGreaterThanOrEqual(
            pitchHeight(profile.leftHandRange.low),
          );
          expect(pitchHeight(pitch)).toBeLessThanOrEqual(
            pitchHeight(profile.leftHandRange.high),
          );
        }
        const rightHeights = event.rightHand.map((pitch) =>
          Number(pitchHeight(pitch)),
        );
        const leftHeights = event.leftHand.map((pitch) =>
          Number(pitchHeight(pitch)),
        );
        expect(
          Math.max(...rightHeights) - Math.min(...rightHeights),
        ).toBeLessThanOrEqual(profile.maxRightHandSpan);
        expect(
          Math.max(...leftHeights) - Math.min(...leftHeights),
        ).toBeLessThanOrEqual(profile.maxLeftHandSpan);
        expect(Math.min(...rightHeights)).toBeGreaterThanOrEqual(
          Math.max(...leftHeights),
        );
      }
    }
    expect(arrangeOrgan(input)).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it('accepts a generated progression as fixed organ harmony', () => {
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
    const arranged = arrangeOrgan({ melody, chords: progression.chords });
    expect(arranged.status).toBe('success');
    expect(arranged.candidates.length).toBeGreaterThan(0);
  });
});
