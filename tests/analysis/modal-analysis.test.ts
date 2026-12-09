import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import { HARMONIC_PROFILES } from '../../src/profiles/harmonic-profiles.js';
import {
  analyzeModalCandidates,
  spellModalScale,
} from '../../src/analysis/modal-analysis.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const note = (
  letter: string,
  accidental: number,
  octave: number,
  start: number,
) => ({
  kind: 'note',
  pitch: { letter, accidental, octave },
  start: time(start),
  duration: time(1),
});

describe('modal key analysis', () => {
  it('spells all modal scales with correct letters and accidentals', () => {
    const d = createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 });
    expect(
      spellModalScale(d, 'dorian').map(
        (pitch) => pitch.letter + pitch.accidental,
      ),
    ).toEqual(['D0', 'E0', 'F0', 'G0', 'A0', 'B0', 'C0']);
    expect(
      spellModalScale(d, 'phrygian').map(
        (pitch) => pitch.letter + pitch.accidental,
      ),
    ).toEqual(['D0', 'E-1', 'F0', 'G0', 'A0', 'B-1', 'C0']);
    expect(
      spellModalScale(d, 'lydian').map(
        (pitch) => pitch.letter + pitch.accidental,
      ),
    ).toEqual(['D0', 'E0', 'F1', 'G1', 'A0', 'B0', 'C1']);
    expect(
      spellModalScale(d, 'locrian').map(
        (pitch) => pitch.letter + pitch.accidental,
      ),
    ).toEqual(['D0', 'E-1', 'F0', 'G0', 'A-1', 'B-1', 'C0']);
    expect(spellModalScale(d, 'harmonic-minor').at(-1)).toEqual({
      letter: 'C',
      accidental: 1,
      octave: 5,
    });
  });

  it('ranks modal evidence and reports raw scores only', () => {
    const melody = [
      note('D', 0, 4, 0),
      note('F', 0, 4, 1),
      note('A', 0, 4, 2),
      note('C', 0, 5, 3),
      note('D', 0, 5, 4),
    ];
    const candidates = analyzeModalCandidates({ melody });
    expect(candidates).toHaveLength(96);
    expect(candidates[0]).toMatchObject({
      tonic: { letter: 'D', accidental: 0 },
      mode: 'dorian',
      inScaleNoteCount: 5,
      outOfScaleNoteCount: 0,
      tonicPhraseEndingCount: 1,
      characteristicToneCount: 0,
      evidenceScore: 13,
    });
    for (let index = 1; index < candidates.length; index += 1) {
      expect(candidates[index - 1]?.evidenceScore).toBeGreaterThanOrEqual(
        candidates[index]?.evidenceScore ?? 0,
      );
    }
  });

  it('applies hard mode hints and validates inputs', () => {
    const melody = [note('D', 0, 4, 0)];
    const hinted = analyzeModalCandidates({
      melody,
      keyHint: {
        tonic: createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 }),
        mode: 'mixolydian',
      },
    });
    expect(hinted).toHaveLength(1);
    expect(hinted[0]?.mode).toBe('mixolydian');
    expect(() =>
      analyzeModalCandidates({
        melody,
        keyHint: {
          tonic: createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 }),
          mode: 'whole-tone',
        },
      }),
    ).toThrowError('Unsupported modal mode');
    expect(() => analyzeModalCandidates(null)).toThrowError(
      'Expected a plain object',
    );
    expect(() =>
      analyzeModalCandidates({
        melody: Array.from({ length: 257 }, () => note('C', 0, 4, 0)),
      }),
    ).toThrowError('Modal analysis is limited to 256 melody events');
    expect(() =>
      analyzeModalCandidates({
        melody,
        phraseEndings: [time(99)],
      }),
    ).toThrowError('Phrase ending must match a sounding note end');
  });

  it('keeps immutable harmonic profiles with explicit grammar flags', () => {
    expect(Object.isFrozen(HARMONIC_PROFILES)).toBe(true);
    expect(HARMONIC_PROFILES.modal.raiseMinorLeadingTone).toBe(false);
    expect(HARMONIC_PROFILES.romantic.useSevenths).toBe(true);
    expect(HARMONIC_PROFILES.romantic.useSecondaryDominants).toBe(true);
    expect(HARMONIC_PROFILES['pop-worship'].loopBonus).toBe(2);
    expect(HARMONIC_PROFILES.baroque.cadenceBonus).toBe(2);
  });
});
