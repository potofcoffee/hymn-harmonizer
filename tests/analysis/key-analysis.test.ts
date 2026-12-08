import { describe, expect, it } from 'vitest';
import { analyzeKeyCandidates } from '../../src/analysis/key-analysis.js';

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

describe('major/minor key analysis', () => {
  it('ranks a major tonic ending above its relative-minor alternative', () => {
    const candidates = analyzeKeyCandidates({
      melody: [
        note('C', 0, 4, 0),
        note('D', 0, 4, 1),
        note('E', 0, 4, 2),
        note('G', 0, 4, 3),
        note('C', 0, 4, 4),
      ],
    });

    expect(candidates[0]).toMatchObject({
      tonic: { letter: 'C', accidental: 0 },
      mode: 'major',
      inScaleNoteCount: 5,
      outOfScaleNoteCount: 0,
      tonicPhraseEndingCount: 1,
      evidenceScore: 13,
    });
    expect(candidates).toHaveLength(24);
  });

  it('uses a hard spelled key hint and reports natural-minor pitch evidence', () => {
    const candidates = analyzeKeyCandidates({
      melody: [
        note('D', -1, 4, 0),
        note('E', -1, 4, 1),
        note('F', -1, 4, 2),
        note('G', -1, 4, 3),
        note('A', -1, 4, 4),
        note('A', 0, 4, 5),
        note('C', 0, 5, 6),
        note('D', -1, 5, 7),
      ],
      keyHint: {
        tonic: { letter: 'D', accidental: -1, octave: 4 },
        mode: 'minor',
      },
    });

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      tonic: { letter: 'D', accidental: -1 },
      mode: 'minor',
      inScaleNoteCount: 8,
      outOfScaleNoteCount: 0,
      tonicPhraseEndingCount: 1,
    });
  });

  it('accepts explicit phrase endings and rejects endings outside note ends', () => {
    const melody = [note('G', 0, 4, 0), note('D', 0, 4, 1)];
    expect(
      analyzeKeyCandidates({ melody, phraseEndings: [time(1), time(2)] })[0],
    ).toMatchObject({ tonicPhraseEndingCount: 1 });
    expect(() =>
      analyzeKeyCandidates({ melody, phraseEndings: [time(3)] }),
    ).toThrowError('Phrase ending must match a sounding note end');
  });

  it('rejects invalid key hints and oversized melody analysis input', () => {
    expect(() =>
      analyzeKeyCandidates({
        melody: [note('C', 0, 4, 0)],
        keyHint: {
          tonic: { letter: 'H', accidental: 0, octave: 4 },
          mode: 'major',
        },
      }),
    ).toThrowError('Invalid spelled pitch');
    expect(() =>
      analyzeKeyCandidates({ melody: new Array(257).fill(note('C', 0, 4, 0)) }),
    ).toThrowError('Key analysis is limited to 256 melody events');
  });

  it('accepts a melody with rests and rejects unsupported modes and sparse endings', () => {
    expect(
      analyzeKeyCandidates({
        melody: [
          note('C', 0, 4, 0),
          { kind: 'rest', start: time(1), duration: time(1) },
          note('G', 0, 4, 2),
        ],
      }),
    ).toHaveLength(24);
    expect(() =>
      analyzeKeyCandidates({
        melody: [note('C', 0, 4, 0)],
        keyHint: {
          tonic: { letter: 'C', accidental: 0, octave: 4 },
          mode: 'dorian',
        },
      }),
    ).toThrowError('Mode must be major or minor');
    const sparseEndings = new Array(1);
    expect(() =>
      analyzeKeyCandidates({
        melody: [note('C', 0, 4, 0)],
        phraseEndings: sparseEndings,
      }),
    ).toThrowError('Phrase endings may not be missing');
  });
});
