import { pitchClass, pitchHeight } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import type { TimedChord } from '../harmony/chord.js';
import { chordTonePitchClasses } from '../harmony/chord-spelling.js';
import {
  ORGAN_WEIGHTS,
  type OrganProfile,
  type OrganRuleName,
  type OrganRuleSeverity,
} from '../profiles/organ-profiles.js';

/** Hands and pedal involved in an organ layout. */
export type OrganVoice = 'melody' | 'right-hand' | 'left-hand' | 'pedal';

/** Rule code or a documented soft scoring observation. */
export type OrganFindingCode = OrganRuleName;

/** One checkable observation with severity, location and score impact. */
export interface OrganRuleFinding {
  readonly code: OrganFindingCode;
  readonly severity: OrganRuleSeverity | 'info';
  readonly sliceIndex: number;
  readonly voices: readonly OrganVoice[];
  readonly message: string;
  readonly scoreImpact: number;
}

/** Pure result of evaluating one organ vertical slice. */
export interface OrganEvaluation {
  readonly findings: readonly OrganRuleFinding[];
  readonly hardBlocked: boolean;
  readonly scoreImpact: number;
}

/** One timed organ layout; melody stays on top of the right hand. */
export interface OrganLayout {
  readonly melody: SpelledPitch;
  readonly rightHand: readonly SpelledPitch[];
  readonly leftHand: readonly SpelledPitch[];
  readonly pedal: SpelledPitch | null;
}

/** All context needed to evaluate a layout without hidden state. */
export interface OrganRuleContext {
  readonly sliceIndex: number;
  readonly chord: TimedChord;
  readonly layout: OrganLayout;
  readonly profile: OrganProfile;
  readonly tonicPitchClass: number;
  readonly previous:
    { readonly chord: TimedChord; readonly layout: OrganLayout } | undefined;
  readonly isFinalSlice: boolean;
}

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function height(pitch: SpelledPitch): number {
  return Number(pitchHeight(pitch));
}

function span(pitches: readonly SpelledPitch[]): number {
  if (pitches.length === 0) {
    return 0;
  }
  const heights = pitches.map(height);
  return Math.max(...heights) - Math.min(...heights);
}

/** Evaluate every profile-classified rule for one timed organ layout. */
export function evaluateOrganRules(context: OrganRuleContext): OrganEvaluation {
  const { chord, layout, profile, sliceIndex, previous } = context;
  const findings: OrganRuleFinding[] = [];
  let hardBlocked = false;

  function add(
    code: OrganFindingCode,
    severity: OrganRuleSeverity | 'info',
    voices: readonly OrganVoice[],
    message: string,
    scoreImpact: number,
  ): void {
    findings.push(
      Object.freeze({
        code,
        severity,
        sliceIndex,
        voices: Object.freeze([...voices]),
        message,
        scoreImpact: roundScore(scoreImpact),
      }),
    );
    if (severity === 'hard') {
      hardBlocked = true;
    }
  }

  function severity(rule: OrganRuleName): OrganRuleSeverity {
    return profile.rules[rule];
  }

  function impact(rule: OrganRuleName, score: number): number {
    const ruleSeverity = severity(rule);
    return ruleSeverity === 'soft' ? score : 0;
  }

  const tones = chordTonePitchClasses(chord.root, chord.quality);
  const rootPitchClass = pitchClass(chord.root);
  const melodyHeight = height(layout.melody);
  const rightHeights = layout.rightHand.map(height);
  const leftHeights = layout.leftHand.map(height);
  const rightPitches = layout.rightHand.map(pitchClass);
  const leftPitches = layout.leftHand.map(pitchClass);

  function inRange(
    pitches: readonly SpelledPitch[],
    limits: { readonly low: SpelledPitch; readonly high: SpelledPitch },
    voice: OrganVoice,
  ): void {
    for (const pitch of pitches) {
      const value = height(pitch);
      if (value < height(limits.low) || value > height(limits.high)) {
        add(
          'range',
          severity('range'),
          [voice],
          `${voice} is outside its range`,
          0,
        );
      }
    }
  }

  inRange(layout.rightHand, profile.rightHandRange, 'right-hand');
  inRange(layout.leftHand, profile.leftHandRange, 'left-hand');
  if (layout.pedal !== null) {
    inRange([layout.pedal], profile.pedalRange, 'pedal');
  }

  if (
    !rightHeights.includes(melodyHeight) ||
    Math.max(...rightHeights) !== melodyHeight
  ) {
    add(
      'melody-fixed',
      severity('melody-fixed'),
      ['melody', 'right-hand'],
      'The melody must be present and highest in the right hand',
      0,
    );
  }

  const rightSpan = span(layout.rightHand);
  const leftSpan = span(layout.leftHand);
  if (rightSpan > profile.maxRightHandSpan) {
    add(
      'hand-span',
      severity('hand-span'),
      ['right-hand'],
      `Right-hand span of ${rightSpan} semitones exceeds the profile limit`,
      0,
    );
  }
  if (leftSpan > profile.maxLeftHandSpan) {
    add(
      'hand-span',
      severity('hand-span'),
      ['left-hand'],
      `Left-hand span of ${leftSpan} semitones exceeds the profile limit`,
      0,
    );
  }

  const highestLeft =
    leftHeights.length === 0 ? -Infinity : Math.max(...leftHeights);
  const lowestRight =
    rightHeights.length === 0 ? Infinity : Math.min(...rightHeights);
  if (lowestRight < highestLeft) {
    add(
      'hand-order',
      severity('hand-order'),
      ['right-hand', 'left-hand'],
      'The hands cross between right and left',
      0,
    );
  }

  for (const [pitches, code, voice] of [
    [rightPitches, 'right-hand-chord-tones', 'right-hand'],
    [leftPitches, 'left-hand-chord-tones', 'left-hand'],
  ] as const) {
    const nonMelody = pitches.filter(
      (pitchClassValue) => pitchClassValue !== pitchClass(layout.melody),
    );
    if (nonMelody.some((value) => !tones.includes(value))) {
      add(
        code,
        severity(code),
        [voice],
        `${voice} contains a note outside the chord`,
        0,
      );
    }
  }

  if (layout.pedal !== null) {
    const pedalPitchClass = pitchClass(layout.pedal);
    if (!tones.includes(pedalPitchClass)) {
      add(
        'pedal-chord-tone',
        severity('pedal-chord-tone'),
        ['pedal'],
        'The pedal does not sound a chord tone',
        0,
      );
    }
    if (pedalPitchClass === rootPitchClass) {
      add(
        'pedal-root',
        severity('pedal-root'),
        ['pedal'],
        'The pedal sounds the chord root',
        impact('pedal-root', ORGAN_WEIGHTS.pedalRoot),
      );
    }
    if (previous !== undefined && previous.layout.pedal !== null) {
      const move = Math.abs(
        height(layout.pedal) - height(previous.layout.pedal),
      );
      if (move > profile.maxPedalLeap) {
        add(
          'pedal-leap',
          severity('pedal-leap'),
          ['pedal'],
          `Pedal moves ${move} semitones beyond the profile limit`,
          impact('pedal-leap', ORGAN_WEIGHTS.pedalLeapPenalty),
        );
      }
      if (move <= ORGAN_WEIGHTS.pedalStepThreshold) {
        add(
          'pedal-stepwise',
          severity('pedal-stepwise'),
          ['pedal'],
          'The pedal moves by step or remains stationary',
          impact('pedal-stepwise', ORGAN_WEIGHTS.pedalStep),
        );
      } else if (move > 5) {
        add(
          'pedal-stepwise',
          severity('pedal-stepwise'),
          ['pedal'],
          `The pedal leaps ${move} semitones`,
          impact('pedal-stepwise', ORGAN_WEIGHTS.pedalLeapPenalty * (move - 5)),
        );
      }
    }
  }

  if (context.isFinalSlice && layout.pedal !== null) {
    if (pitchClass(layout.pedal) === context.tonicPitchClass) {
      add(
        'pedal-cadence',
        severity('pedal-cadence'),
        ['pedal'],
        'The final pedal sounds the tonic',
        impact('pedal-cadence', ORGAN_WEIGHTS.pedalCadence),
      );
    }
  }

  for (const pitch of layout.rightHand) {
    if (height(pitch) === melodyHeight) {
      continue;
    }
    if (Math.abs(height(pitch) - melodyHeight) <= 2) {
      add(
        'melody-clarity',
        severity('melody-clarity'),
        ['melody', 'right-hand'],
        'A right-hand chord tone crowds the melody',
        impact('melody-clarity', ORGAN_WEIGHTS.melodyClarity),
      );
    }
  }

  const extraRightHandTones = layout.rightHand.filter(
    (pitch) => height(pitch) !== melodyHeight,
  ).length;
  if (extraRightHandTones > 0) {
    add(
      'right-hand-enrichment',
      severity('right-hand-enrichment'),
      ['right-hand'],
      'The right hand adds chord tones beneath the melody',
      impact(
        'right-hand-enrichment',
        ORGAN_WEIGHTS.rightHandEnrichment * extraRightHandTones,
      ),
    );
  }

  const manualTones = new Set([...rightPitches, ...leftPitches]);
  if (layout.pedal !== null) {
    manualTones.add(pitchClass(layout.pedal));
  }
  if (tones.every((tone) => manualTones.has(tone))) {
    add(
      'left-hand-completeness',
      severity('left-hand-completeness'),
      ['left-hand', 'pedal'],
      'The manual and pedal layout sounds every chord tone',
      impact('left-hand-completeness', ORGAN_WEIGHTS.completeness),
    );
  } else {
    add(
      'left-hand-completeness',
      severity('left-hand-completeness'),
      ['left-hand', 'pedal'],
      'At least one chord tone is missing from the layout',
      impact('left-hand-completeness', ORGAN_WEIGHTS.incompleteness),
    );
  }

  if (leftSpan > ORGAN_WEIGHTS.spanComfortThreshold) {
    add(
      'span-comfort',
      severity('span-comfort'),
      ['left-hand'],
      'The left hand uses a wide, less comfortable span',
      impact(
        'span-comfort',
        ORGAN_WEIGHTS.spanComfort *
          (leftSpan - ORGAN_WEIGHTS.spanComfortThreshold),
      ),
    );
  }

  return Object.freeze({
    findings: Object.freeze(findings),
    hardBlocked,
    scoreImpact: roundScore(
      findings.reduce((sum, finding) => sum + finding.scoreImpact, 0),
    ),
  });
}
