import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateProgressions } from '../../src/harmony/progression-search.js';
import { realizeGuitarSymbols } from '../../src/arrangement/guitar-symbols.js';
import { validateRecord } from '../../src/core/validation.js';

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
const cMajorHint = {
  tonic: { letter: 'C', accidental: 0, octave: 4 },
  mode: 'major',
};

describe('bounded tonal progression search', () => {
  it('generates repeatable alternatives for original major and minor fixture phrases', () => {
    for (const fixtureName of [
      'm2-original-major.json',
      'm2-original-minor.json',
    ]) {
      const fixturePath = resolve('tests/fixtures', fixtureName);
      const fixture = validateRecord(
        JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown,
        ['provenance', 'input'],
        '$fixture',
      );
      const result = generateProgressions(fixture.input);
      expect(result.status, fixtureName).toBe('success');
      if (result.status !== 'success') {
        continue;
      }
      expect(result.candidates.length, fixtureName).toBeGreaterThanOrEqual(3);
      expect(result.melody).toEqual(
        validateRecord(fixture.input, ['keyHint', 'melody', 'phraseEndings'])
          .melody,
      );
      expect(generateProgressions(fixture.input)).toEqual(result);
      expect(JSON.parse(JSON.stringify(result)) as unknown).toEqual(result);
      for (const candidate of result.candidates) {
        expect(
          candidate.chords.every(({ quality }) =>
            ['major', 'minor', 'diminished'].includes(quality),
          ),
        ).toBe(true);
        expect(
          candidate.chords.reduce(
            (sum, chord) =>
              sum + chord.duration.numerator / chord.duration.denominator,
            0,
          ),
        ).toBe(fixtureName.includes('minor') ? 8 : 7);
      }
    }
  });

  it('returns distinct stable top-K diatonic progressions and score components', () => {
    const input = {
      melody: [
        note('C', 0, 4, 0),
        note('D', 0, 4, 1),
        note('E', 0, 4, 2),
        note('F', 0, 4, 3),
        note('G', 0, 4, 4),
        note('A', 0, 4, 5),
        note('G', 0, 4, 6),
        note('E', 0, 4, 7),
        note('D', 0, 4, 8),
        note('C', 0, 4, 9),
      ],
      keyHint: cMajorHint,
      options: { maxCandidates: 5 },
    };
    const result = generateProgressions(input);

    expect(result.status).toBe('success');
    if (result.status !== 'success') {
      return;
    }
    expect(result.candidates.length).toBeGreaterThanOrEqual(3);
    expect(
      new Set(
        result.candidates.map(({ chords }) =>
          chords
            .map(
              ({ root, quality }) =>
                `${root.letter}${root.accidental}:${quality}`,
            )
            .join('|'),
        ),
      ).size,
    ).toBe(result.candidates.length);
    expect(result.candidates.map(({ rank }) => rank)).toEqual(
      result.candidates.map((_, index) => index + 1),
    );
    expect(result.candidates[0]?.score).toMatchObject({
      melodyFit: expect.any(Number),
      keyFit: expect.any(Number),
      cadenceBonus: expect.any(Number),
      changePenalty: expect.any(Number),
      total: expect.any(Number),
    });
    expect(generateProgressions(input)).toEqual(result);
    expect(
      result.candidates[0]?.chords.every(({ quality }) =>
        ['major', 'minor', 'diminished'].includes(quality),
      ),
    ).toBe(true);
  });

  it('scores a dominant-to-tonic phrase ending and composes with M1 realization', () => {
    const input = {
      melody: [note('G', 0, 4, 0), note('D', 0, 4, 1), note('C', 0, 4, 2)],
      keyHint: cMajorHint,
      phraseEndings: [time(3)],
      harmonicChangePoints: [time(0), time(1), time(2)],
      options: { maxCandidates: 5 },
    };
    const result = generateProgressions(input);

    expect(result.status).toBe('success');
    if (result.status !== 'success') {
      return;
    }
    const best = result.candidates[0];
    expect(best?.chords.at(-1)).toMatchObject({
      root: { letter: 'C' },
      quality: 'major',
    });
    expect(best?.score.cadenceBonus).toBeGreaterThanOrEqual(3);
    expect(
      realizeGuitarSymbols({
        melody: input.melody,
        chords: best?.chords,
      }).guitarSymbols.at(-1)?.symbol,
    ).toBe('C');
  });

  it('does not change harmony on a passing note unless the caller opts in', () => {
    const melody = [
      note('C', 0, 4, 0),
      note('D', 0, 4, 1),
      note('E', 0, 4, 2),
      note('G', 0, 4, 3),
    ];
    const defaultRhythm = generateProgressions({ melody, keyHint: cMajorHint });
    expect(defaultRhythm.status).toBe('success');
    if (defaultRhythm.status !== 'success') {
      return;
    }
    expect(
      defaultRhythm.candidates[0]?.chords.some(
        ({ start }) => start.numerator === 1,
      ),
    ).toBe(false);

    const explicitRhythm = generateProgressions({
      melody,
      keyHint: cMajorHint,
      harmonicChangePoints: [time(0), time(1), time(3)],
      pinnedChords: [
        {
          at: time(1),
          root: { letter: 'D', accidental: 0, octave: 3 },
          quality: 'minor',
        },
      ],
    });
    expect(explicitRhythm.status).toBe('success');
    if (explicitRhythm.status === 'success') {
      expect(
        explicitRhythm.candidates[0]?.chords.some(
          ({ start, root, quality }) =>
            start.numerator === 1 && root.letter === 'D' && quality === 'minor',
        ),
      ).toBe(true);
    }
  });

  it('returns structured unsatisfiable diagnostics for contradictory pinned chords', () => {
    const result = generateProgressions({
      melody: [note('C', 0, 4, 0), note('D', 0, 4, 1)],
      keyHint: cMajorHint,
      pinnedChords: [
        {
          at: time(0),
          root: { letter: 'C', accidental: 0, octave: 3 },
          quality: 'major',
        },
        {
          at: time(0),
          root: { letter: 'D', accidental: 0, octave: 3 },
          quality: 'minor',
        },
      ],
    });

    expect(result).toMatchObject({
      status: 'unsatisfiable',
      candidates: [],
      diagnostics: [{ code: 'UNSATISFIABLE_CONSTRAINTS' }],
    });
  });

  it('rejects invalid change points, pins, and search budgets instead of truncating', () => {
    const melody = [note('C', 0, 4, 0), note('E', 0, 4, 1)];
    expect(() =>
      generateProgressions({ melody, harmonicChangePoints: [time(1)] }),
    ).toThrowError(
      'Harmonic change points must include the first sounding note',
    );
    expect(() =>
      generateProgressions({
        melody,
        harmonicChangePoints: [time(0), time(3)],
      }),
    ).toThrowError('Harmonic change point must match a sounding note onset');
    expect(() =>
      generateProgressions({ melody, options: { beamWidth: 65 } }),
    ).toThrowError('beamWidth must be an integer from 1 through 64');
    expect(() =>
      generateProgressions({ melody, options: { maxCandidates: 0 } }),
    ).toThrowError('maxCandidates must be an integer from 1 through 20');
    expect(() =>
      generateProgressions({ melody, harmonicChangePoints: new Array(1) }),
    ).toThrowError('Harmonic change points may not be missing');
    expect(() =>
      generateProgressions({
        melody,
        pinnedChords: [
          {
            at: time(0),
            root: { letter: 'C', accidental: 0, octave: 3 },
            quality: 'power',
          },
        ],
      }),
    ).toThrowError('Unsupported pinned chord quality');
  });

  it('returns an unsatisfiable result when the hard key hint cannot contain a pin', () => {
    const result = generateProgressions({
      melody: [note('C', 0, 4, 0), note('D', 0, 4, 1)],
      keyHint: cMajorHint,
      pinnedChords: [
        {
          at: time(0),
          root: { letter: 'F', accidental: 1, octave: 3 },
          quality: 'major',
        },
      ],
    });
    expect(result).toMatchObject({
      status: 'unsatisfiable',
      search: { keysSearched: 0 },
      diagnostics: [{ pinnedChordCount: 1, keyHintApplied: true }],
    });
  });

  it('rejects the combined change-point and pinned-onset budget', () => {
    const melody = Array.from({ length: 65 }, (_, index) =>
      note('C', 0, 4, index),
    );
    const harmonicChangePoints = Array.from({ length: 64 }, (_, index) =>
      time(index),
    );
    expect(() =>
      generateProgressions({
        melody,
        harmonicChangePoints,
        pinnedChords: [
          {
            at: time(64),
            root: { letter: 'C', accidental: 0, octave: 3 },
            quality: 'major',
          },
        ],
      }),
    ).toThrowError(
      'Harmonic change points including pinned chords exceed 64 entries',
    );
  });
});
