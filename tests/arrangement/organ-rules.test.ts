import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import type { TimedChord } from '../../src/harmony/chord.js';
import { ORGAN_PROFILES } from '../../src/profiles/organ-profiles.js';
import type { OrganProfile } from '../../src/profiles/organ-profiles.js';
import {
  evaluateOrganRules,
  type OrganLayout,
  type OrganRuleContext,
} from '../../src/arrangement/organ-rules.js';

const pitch = (letter: string, accidental: number, octave: number) =>
  createSpelledPitch({ letter, accidental, octave });

const C_MAJOR: TimedChord = {
  root: pitch('C', 0, 3),
  quality: 'major',
  start: { numerator: 0, denominator: 1 },
  duration: { numerator: 1, denominator: 1 },
};

const SUS2: TimedChord = { ...C_MAJOR, quality: 'sus2' };

const DEFAULT_LAYOUT: OrganLayout = {
  melody: pitch('C', 0, 4),
  rightHand: [pitch('C', 0, 4)],
  leftHand: [pitch('E', 0, 3), pitch('G', 0, 3)],
  pedal: pitch('C', 0, 2),
};

function context(overrides: Partial<OrganRuleContext> = {}): OrganRuleContext {
  return {
    sliceIndex: 0,
    chord: C_MAJOR,
    layout: DEFAULT_LAYOUT,
    profile: ORGAN_PROFILES.congregational,
    tonicPitchClass: 0,
    previous: undefined,
    isFinalSlice: false,
    ...overrides,
  };
}

describe('organ rule evaluation', () => {
  it('treats out-of-range manual and pedal notes as hard violations', () => {
    const evaluation = evaluateOrganRules(
      context({
        layout: { ...DEFAULT_LAYOUT, rightHand: [pitch('C', 0, 6)] },
      }),
    );
    expect(evaluation.hardBlocked).toBe(true);
    expect(
      evaluation.findings.some(
        (finding) => finding.code === 'range' && finding.severity === 'hard',
      ),
    ).toBe(true);
  });

  it('requires the fixed melody to remain highest in the right hand', () => {
    const evaluation = evaluateOrganRules(
      context({ layout: { ...DEFAULT_LAYOUT, rightHand: [pitch('E', 0, 4)] } }),
    );
    expect(evaluation.hardBlocked).toBe(true);
    expect(
      evaluation.findings.some((finding) => finding.code === 'melody-fixed'),
    ).toBe(true);
  });

  it('enforces hand spans and hand ordering as hard constraints', () => {
    const spanEvaluation = evaluateOrganRules(
      context({
        layout: {
          ...DEFAULT_LAYOUT,
          leftHand: [pitch('C', 0, 3), pitch('C', 0, 5)],
        },
      }),
    );
    expect(spanEvaluation.hardBlocked).toBe(true);
    expect(
      spanEvaluation.findings.some((finding) => finding.code === 'hand-span'),
    ).toBe(true);

    const crossing = evaluateOrganRules(
      context({
        layout: { ...DEFAULT_LAYOUT, leftHand: [pitch('E', 0, 4)] },
      }),
    );
    expect(crossing.hardBlocked).toBe(true);
    expect(
      crossing.findings.some((finding) => finding.code === 'hand-order'),
    ).toBe(true);
  });

  it('requires chord tones in all voices including the pedal', () => {
    const badPedal = evaluateOrganRules(
      context({ layout: { ...DEFAULT_LAYOUT, pedal: pitch('F', 0, 2) } }),
    );
    expect(badPedal.hardBlocked).toBe(true);
    expect(
      badPedal.findings.some((finding) => finding.code === 'pedal-chord-tone'),
    ).toBe(true);

    const badLeftHand = evaluateOrganRules(
      context({
        layout: { ...DEFAULT_LAYOUT, leftHand: [pitch('F', 0, 3)] },
      }),
    );
    expect(badLeftHand.hardBlocked).toBe(true);
    expect(
      badLeftHand.findings.some(
        (finding) => finding.code === 'left-hand-chord-tones',
      ),
    ).toBe(true);
  });

  it('classifies pedal leaps by profile', () => {
    const previous = {
      chord: C_MAJOR,
      layout: { ...DEFAULT_LAYOUT, pedal: pitch('C', 0, 2) },
    };
    const layout = { ...DEFAULT_LAYOUT, pedal: pitch('G', 0, 3) };
    const congregational = evaluateOrganRules(
      context({ previous, layout, isFinalSlice: true }),
    );
    const festive = evaluateOrganRules(
      context({
        previous,
        layout,
        profile: ORGAN_PROFILES.festive,
        isFinalSlice: true,
      }),
    );
    expect(congregational.hardBlocked).toBe(true);
    expect(
      congregational.findings.find((finding) => finding.code === 'pedal-leap'),
    ).toMatchObject({ severity: 'hard' });
    expect(
      festive.findings.find((finding) => finding.code === 'pedal-leap'),
    ).toMatchObject({
      severity: 'soft',
      scoreImpact: -2,
    });
    expect(festive.hardBlocked).toBe(false);
  });

  it('rewards stepwise pedal motion, root position and final tonic', () => {
    const previous = {
      chord: C_MAJOR,
      layout: { ...DEFAULT_LAYOUT, pedal: pitch('C', 0, 2) },
    };
    const evaluation = evaluateOrganRules(
      context({ previous, isFinalSlice: true }),
    );
    expect(
      evaluation.findings.find((finding) => finding.code === 'pedal-stepwise'),
    ).toMatchObject({ severity: 'soft', scoreImpact: 2 });
    expect(
      evaluation.findings.find((finding) => finding.code === 'pedal-root'),
    ).toMatchObject({ scoreImpact: 2 });
    expect(
      evaluation.findings.find((finding) => finding.code === 'pedal-cadence'),
    ).toMatchObject({ scoreImpact: 3 });
    expect(
      evaluation.findings.find(
        (finding) => finding.code === 'left-hand-completeness',
      ),
    ).toMatchObject({ scoreImpact: 2 });
  });

  it('penalizes crowded melody notes and wide left-hand spans', () => {
    const crowded = evaluateOrganRules(
      context({
        chord: SUS2,
        layout: {
          melody: pitch('D', 0, 4),
          rightHand: [pitch('C', 0, 4), pitch('D', 0, 4)],
          leftHand: [pitch('G', 0, 3)],
          pedal: pitch('C', 0, 2),
        },
      }),
    );
    expect(
      crowded.findings.find((finding) => finding.code === 'melody-clarity'),
    ).toMatchObject({ severity: 'soft', scoreImpact: -3 });

    const wide = evaluateOrganRules(
      context({
        layout: {
          ...DEFAULT_LAYOUT,
          leftHand: [pitch('C', 0, 3), pitch('C', 0, 5)],
        },
      }),
    );
    expect(
      wide.findings.find((finding) => finding.code === 'span-comfort'),
    ).toMatchObject({ scoreImpact: -16 });
  });

  it('disables pedal rules and reports missing tones in manualiter style', () => {
    const profile: OrganProfile = ORGAN_PROFILES.manualiter;
    const rootPedal = evaluateOrganRules(
      context({
        profile,
        layout: { ...DEFAULT_LAYOUT, pedal: pitch('C', 0, 2) },
      }),
    );
    expect(
      rootPedal.findings.some(
        (finding) =>
          finding.code === 'pedal-root' && finding.severity === 'disabled',
      ),
    ).toBe(true);

    const foreignPedal = evaluateOrganRules(
      context({
        profile,
        layout: { ...DEFAULT_LAYOUT, pedal: pitch('F', 0, 2) },
      }),
    );
    expect(
      foreignPedal.findings.some(
        (finding) =>
          finding.code === 'pedal-chord-tone' && finding.severity === 'hard',
      ),
    ).toBe(false);
  });

  it('returns frozen findings whose impacts sum to the evaluation total', () => {
    const evaluation = evaluateOrganRules(context());
    expect(evaluation.scoreImpact).toBe(
      evaluation.findings.reduce(
        (sum, finding) => sum + finding.scoreImpact,
        0,
      ),
    );
    expect(evaluateOrganRules(context())).toEqual(evaluation);
    expect(Object.isFrozen(evaluation)).toBe(true);
    expect(Object.isFrozen(evaluation.findings)).toBe(true);
    expect(Object.isFrozen(evaluation.findings[0])).toBe(true);
  });
});
