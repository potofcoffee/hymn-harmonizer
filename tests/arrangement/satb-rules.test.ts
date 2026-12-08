import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import type { TimedChord } from '../../src/harmony/chord.js';
import { SATB_PROFILES } from '../../src/profiles/satb-profiles.js';
import type { SatbProfile } from '../../src/profiles/satb-profiles.js';
import {
  evaluateSatbRules,
  type SatbRuleContext,
  type SatbVoicing,
} from '../../src/arrangement/satb-rules.js';

type PitchSpec = readonly [string, number, number];

const p = (spec: PitchSpec) =>
  createSpelledPitch({ letter: spec[0], accidental: spec[1], octave: spec[2] });

const v = (
  soprano: PitchSpec,
  alto: PitchSpec,
  tenor: PitchSpec,
  bass: PitchSpec,
): SatbVoicing => ({
  soprano: p(soprano),
  alto: p(alto),
  tenor: p(tenor),
  bass: p(bass),
});

const C_MAJOR: TimedChord = {
  root: p(['C', 0, 3]),
  quality: 'major',
  start: { numerator: 0, denominator: 1 },
  duration: { numerator: 1, denominator: 1 },
};

function context(overrides: Partial<SatbRuleContext> = {}): SatbRuleContext {
  return {
    sliceIndex: 0,
    chord: C_MAJOR,
    voicing: v(['C', 0, 4], ['E', 0, 4], ['G', 0, 3], ['C', 0, 3]),
    profile: SATB_PROFILES.traditional,
    tonicPitchClass: 0,
    leadingTonePitchClass: 11,
    previous: undefined,
    isFinalSlice: false,
    ...overrides,
  };
}

describe('SATB rule evaluation', () => {
  it('treats out-of-range pitches as hard violations', () => {
    const evaluation = evaluateSatbRules(
      context({
        voicing: v(['C', 0, 4], ['C', 0, 6], ['G', 0, 3], ['C', 0, 3]),
      }),
    );
    expect(evaluation.hardBlocked).toBe(true);
    expect(
      evaluation.findings.some(
        (finding) =>
          finding.code === 'range' &&
          finding.severity === 'hard' &&
          finding.voices.includes('alto'),
      ),
    ).toBe(true);
  });

  it('detects crossing between adjacent voices', () => {
    const evaluation = evaluateSatbRules(
      context({
        voicing: v(['C', 0, 4], ['D', 0, 5], ['G', 0, 3], ['C', 0, 3]),
      }),
    );
    expect(evaluation.hardBlocked).toBe(true);
    expect(
      evaluation.findings.find((finding) => finding.code === 'crossing'),
    ).toMatchObject({
      voices: ['soprano', 'alto'],
      severity: 'hard',
    });
  });

  it('classifies overlap strictly by profile', () => {
    const previous = {
      chord: C_MAJOR,
      voicing: v(['G', 0, 4], ['E', 0, 4], ['C', 0, 4], ['C', 0, 3]),
    };
    const current = v(['E', 0, 5], ['C', 0, 5], ['E', 0, 4], ['A', 0, 2]);
    const traditional = evaluateSatbRules(
      context({ previous, voicing: current }),
    );
    const strict = evaluateSatbRules(
      context({
        previous,
        voicing: current,
        profile: SATB_PROFILES.strict,
      }),
    );
    expect(
      traditional.findings.find((finding) => finding.code === 'overlap'),
    ).toMatchObject({ severity: 'soft', scoreImpact: -2 });
    expect(traditional.hardBlocked).toBe(false);
    expect(strict.hardBlocked).toBe(true);
  });

  it('rejects parallel perfect intervals as hard in traditional style', () => {
    const previous = {
      chord: C_MAJOR,
      voicing: v(['C', 0, 4], ['E', 0, 4], ['G', 0, 3], ['C', 0, 3]),
    };
    const traditional = evaluateSatbRules(
      context({
        previous,
        voicing: v(['D', 0, 4], ['C', 0, 4], ['G', 0, 3], ['D', 0, 3]),
      }),
    );
    const simple = evaluateSatbRules(
      context({
        previous,
        voicing: v(['D', 0, 4], ['C', 0, 4], ['G', 0, 3], ['D', 0, 3]),
        profile: SATB_PROFILES.simple,
      }),
    );
    expect(traditional.hardBlocked).toBe(true);
    expect(
      traditional.findings.find(
        (finding) => finding.code === 'parallel-perfect',
      ),
    ).toMatchObject({ severity: 'hard', voices: ['soprano', 'bass'] });
    expect(simple.hardBlocked).toBe(false);
    expect(
      simple.findings.find((finding) => finding.code === 'parallel-perfect'),
    ).toMatchObject({ severity: 'soft', scoreImpact: -6 });
  });

  it('reports direct perfect intervals as soft outer-voice motion', () => {
    const evaluation = evaluateSatbRules(
      context({
        previous: {
          chord: C_MAJOR,
          voicing: v(['F', 0, 4], ['D', 0, 4], ['A', 0, 3], ['C', 0, 3]),
        },
        voicing: v(['A', 0, 4], ['G', 0, 4], ['E', 0, 4], ['D', 0, 3]),
      }),
    );
    expect(
      evaluation.findings.find((finding) => finding.code === 'direct-perfect'),
    ).toMatchObject({
      severity: 'soft',
      voices: ['soprano', 'bass'],
      scoreImpact: -3,
    });
  });

  it('rejects a doubled leading tone and reports incomplete chords', () => {
    const doubled = evaluateSatbRules(
      context({
        voicing: v(['B', 0, 4], ['G', 0, 3], ['E', 0, 3], ['B', 0, 2]),
      }),
    );
    expect(doubled.hardBlocked).toBe(true);
    expect(
      doubled.findings.some(
        (finding) =>
          finding.code === 'doubled-leading-tone' &&
          finding.severity === 'hard',
      ),
    ).toBe(true);

    const incomplete = evaluateSatbRules(
      context({
        voicing: v(['C', 0, 4], ['E', 0, 4], ['C', 0, 4], ['E', 0, 3]),
      }),
    );
    expect(
      incomplete.findings.find(
        (finding) => finding.code === 'chord-completeness',
      ),
    ).toMatchObject({ severity: 'soft', scoreImpact: -3 });
  });

  it('penalizes large leaps and unresolved leading tones', () => {
    const leap = evaluateSatbRules(
      context({
        previous: {
          chord: C_MAJOR,
          voicing: v(['C', 0, 4], ['G', 0, 3], ['E', 0, 4], ['C', 0, 3]),
        },
        voicing: v(['C', 0, 4], ['G', 0, 3], ['E', 0, 3], ['C', 0, 3]),
      }),
    );
    expect(
      leap.findings.find((finding) => finding.code === 'large-leap'),
    ).toMatchObject({ severity: 'soft', voices: ['tenor'] });
    expect(leap.scoreImpact).toBeLessThan(0);

    const unresolved = evaluateSatbRules(
      context({
        previous: {
          chord: C_MAJOR,
          voicing: v(['B', 0, 4], ['G', 0, 3], ['E', 0, 3], ['C', 0, 3]),
        },
        voicing: v(['D', 0, 4], ['G', 0, 3], ['E', 0, 3], ['C', 0, 3]),
      }),
    );
    expect(
      unresolved.findings.some(
        (finding) => finding.code === 'leading-tone-resolution',
      ),
    ).toBe(true);

    const resolved = evaluateSatbRules(
      context({
        previous: {
          chord: C_MAJOR,
          voicing: v(['B', 0, 4], ['G', 0, 3], ['E', 0, 3], ['C', 0, 3]),
        },
        voicing: v(['C', 0, 4], ['G', 0, 3], ['E', 0, 3], ['C', 0, 3]),
      }),
    );
    expect(
      resolved.findings.some(
        (finding) => finding.code === 'leading-tone-resolution',
      ),
    ).toBe(false);
  });

  it('awards documented cadence and doubling bonuses', () => {
    const evaluation = evaluateSatbRules(
      context({
        isFinalSlice: true,
        previous: {
          chord: {
            root: p(['G', 0, 2]),
            quality: 'major',
            start: { numerator: 0, denominator: 1 },
            duration: { numerator: 1, denominator: 1 },
          },
          voicing: v(['B', 0, 4], ['G', 0, 3], ['D', 0, 3], ['G', 0, 2]),
        },
        voicing: v(['C', 0, 4], ['E', 0, 4], ['G', 0, 3], ['C', 0, 3]),
      }),
    );
    const cadence = evaluation.findings.filter(
      (finding) => finding.code === 'cadence',
    );
    expect(cadence).toHaveLength(3);
    expect(
      evaluation.findings.some(
        (finding) => finding.code === 'root-position-bass',
      ),
    ).toBe(true);
    expect(
      evaluation.findings.some(
        (finding) => finding.code === 'soprano-chord-tone',
      ),
    ).toBe(true);
  });

  it('returns frozen findings whose impacts sum to the evaluation total', () => {
    const profile: SatbProfile = SATB_PROFILES.traditional;
    const evaluation = evaluateSatbRules(context({ profile }));
    expect(evaluation.scoreImpact).toBe(
      evaluation.findings.reduce(
        (sum, finding) => sum + finding.scoreImpact,
        0,
      ),
    );
    expect(Object.isFrozen(evaluation)).toBe(true);
    expect(Object.isFrozen(evaluation.findings)).toBe(true);
    expect(Object.isFrozen(evaluation.findings[0])).toBe(true);
    expect(evaluateSatbRules(context({ profile }))).toEqual(evaluation);
  });
});
