import { pitchClass, pitchHeight, type SpelledPitch } from '../core/pitch.js';
import type { TimedChord } from '../harmony/chord.js';
import { chordTonePitchClasses } from '../harmony/chord-spelling.js';
import {
  SATB_WEIGHTS,
  type SatbProfile,
  type SatbRuleName,
  type SatbRuleSeverity,
  type SatbVoice,
} from '../profiles/satb-profiles.js';

/** A rule code or a documented soft scoring observation. */
export type SatbFindingCode =
  | SatbRuleName
  | 'root-doubling'
  | 'doubled-third'
  | 'soprano-chord-tone'
  | 'root-position-bass'
  | 'cadence';

/** One checkable observation with its severity, location and score impact. */
export interface SatbRuleFinding {
  readonly code: SatbFindingCode;
  readonly severity: SatbRuleSeverity | 'info';
  readonly sliceIndex: number;
  readonly voices: readonly SatbVoice[];
  readonly message: string;
  readonly scoreImpact: number;
}

/** Pure result of evaluating one four-part vertical slice. */
export interface SatbEvaluation {
  readonly findings: readonly SatbRuleFinding[];
  readonly hardBlocked: boolean;
  readonly scoreImpact: number;
}

/** Four sounding pitches at one chord onset. */
export interface SatbVoicing {
  readonly soprano: SpelledPitch;
  readonly alto: SpelledPitch;
  readonly tenor: SpelledPitch;
  readonly bass: SpelledPitch;
}

/** Context required by the rule evaluator; no hidden state is used. */
export interface SatbRuleContext {
  readonly sliceIndex: number;
  readonly chord: TimedChord;
  readonly voicing: SatbVoicing;
  readonly profile: SatbProfile;
  readonly tonicPitchClass: number;
  readonly leadingTonePitchClass: number;
  readonly previous:
    { readonly chord: TimedChord; readonly voicing: SatbVoicing } | undefined;
  readonly isFinalSlice: boolean;
}

export const SATB_VOICES: readonly SatbVoice[] = Object.freeze([
  'soprano',
  'alto',
  'tenor',
  'bass',
]);

const ADJACENT_PAIRS: readonly (readonly [SatbVoice, SatbVoice])[] =
  Object.freeze([
    ['soprano', 'alto'],
    ['alto', 'tenor'],
    ['tenor', 'bass'],
  ]);

const ALL_PAIRS: readonly (readonly [SatbVoice, SatbVoice])[] = Object.freeze([
  ['soprano', 'alto'],
  ['soprano', 'tenor'],
  ['soprano', 'bass'],
  ['alto', 'tenor'],
  ['alto', 'bass'],
  ['tenor', 'bass'],
]);

function roundScore(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function height(pitch: SpelledPitch): number {
  return Number(pitchHeight(pitch));
}

function isPerfect(intervalClass: number): boolean {
  return intervalClass === 0 || intervalClass === 7;
}

function sameDirection(
  previousLeft: number,
  currentLeft: number,
  previousRight: number,
  currentRight: number,
): boolean {
  const left = currentLeft - previousLeft;
  const right = currentRight - previousRight;
  return (left > 0 && right > 0) || (left < 0 && right < 0);
}

/** Evaluate all profile-classified rules for one vertical slice. */
export function evaluateSatbRules(context: SatbRuleContext): SatbEvaluation {
  const { chord, voicing, profile, sliceIndex, previous } = context;
  const findings: SatbRuleFinding[] = [];
  let hardBlocked = false;

  function add(
    code: SatbFindingCode,
    severity: SatbRuleSeverity | 'info',
    voices: readonly SatbVoice[],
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

  function severity(rule: SatbRuleName): SatbRuleSeverity {
    return profile.rules[rule];
  }

  function impact(rule: SatbRuleName, score: number): number {
    return severity(rule) === 'disabled' || severity(rule) === 'hard'
      ? 0
      : score;
  }

  const currentHeight: Record<SatbVoice, number> = {
    soprano: height(voicing.soprano),
    alto: height(voicing.alto),
    tenor: height(voicing.tenor),
    bass: height(voicing.bass),
  };
  const currentPitchClass: Record<SatbVoice, number> = {
    soprano: pitchClass(voicing.soprano),
    alto: pitchClass(voicing.alto),
    tenor: pitchClass(voicing.tenor),
    bass: pitchClass(voicing.bass),
  };

  for (const voice of SATB_VOICES) {
    const limits = profile.ranges[voice];
    const value = currentHeight[voice];
    if (value < height(limits.low) || value > height(limits.high)) {
      add(
        'range',
        severity('range'),
        [voice],
        `${voice} pitch lies outside the ${profile.name} profile range`,
        0,
      );
    }
  }

  for (const [upper, lower] of ADJACENT_PAIRS) {
    if (currentHeight[upper] < currentHeight[lower]) {
      add(
        'crossing',
        severity('crossing'),
        [upper, lower],
        `${upper} crosses below ${lower}`,
        impact('crossing', SATB_WEIGHTS.crossing),
      );
    }
  }

  if (previous !== undefined) {
    const previousHeight: Record<SatbVoice, number> = {
      soprano: height(previous.voicing.soprano),
      alto: height(previous.voicing.alto),
      tenor: height(previous.voicing.tenor),
      bass: height(previous.voicing.bass),
    };
    const previousPitchClass: Record<SatbVoice, number> = {
      soprano: pitchClass(previous.voicing.soprano),
      alto: pitchClass(previous.voicing.alto),
      tenor: pitchClass(previous.voicing.tenor),
      bass: pitchClass(previous.voicing.bass),
    };

    for (const [upper, lower] of ADJACENT_PAIRS) {
      if (
        currentHeight[lower] > previousHeight[upper] ||
        currentHeight[upper] < previousHeight[lower]
      ) {
        add(
          'overlap',
          severity('overlap'),
          [upper, lower],
          `${upper} and ${lower} overlap between adjacent chords`,
          impact('overlap', SATB_WEIGHTS.overlap),
        );
      }
    }

    for (const [left, right] of ALL_PAIRS) {
      const previousInterval =
        Math.abs(previousHeight[left] - previousHeight[right]) % 12;
      const currentInterval =
        Math.abs(currentHeight[left] - currentHeight[right]) % 12;
      if (
        isPerfect(previousInterval) &&
        previousInterval === currentInterval &&
        sameDirection(
          previousHeight[left],
          currentHeight[left],
          previousHeight[right],
          currentHeight[right],
        )
      ) {
        add(
          'parallel-perfect',
          severity('parallel-perfect'),
          [left, right],
          `Parallel perfect interval between ${left} and ${right}`,
          impact('parallel-perfect', SATB_WEIGHTS.parallelPerfect),
        );
      }
    }

    const outerPrevious = previousHeight.soprano;
    const outerCurrent = currentHeight.soprano;
    const bassPrevious = previousHeight.bass;
    const bassCurrent = currentHeight.bass;
    const outerInterval = Math.abs(outerCurrent - bassCurrent) % 12;
    if (
      isPerfect(outerInterval) &&
      sameDirection(outerPrevious, outerCurrent, bassPrevious, bassCurrent) &&
      Math.abs(outerCurrent - outerPrevious) > 2
    ) {
      add(
        'direct-perfect',
        severity('direct-perfect'),
        ['soprano', 'bass'],
        'Direct perfect interval between soprano and bass',
        impact('direct-perfect', SATB_WEIGHTS.directPerfect),
      );
    }

    for (const voice of SATB_VOICES) {
      const move = Math.abs(currentHeight[voice] - previousHeight[voice]);
      if (severity('large-leap') !== 'disabled' && move > 7) {
        const leapPenalty =
          move <= 12
            ? SATB_WEIGHTS.largeLeap * (move - 7)
            : SATB_WEIGHTS.excessiveLeap + SATB_WEIGHTS.largeLeap * 5;
        const tritone =
          Math.abs(currentPitchClass[voice] - previousPitchClass[voice]) %
            12 ===
          6
            ? SATB_WEIGHTS.tritoneLeap
            : 0;
        add(
          'large-leap',
          'soft',
          [voice],
          `${voice} moves by a large leap of ${move} semitones`,
          impact('large-leap', leapPenalty + tritone),
        );
      }
      if (
        severity('leading-tone-resolution') !== 'disabled' &&
        previousPitchClass[voice] === context.leadingTonePitchClass &&
        currentPitchClass[voice] !== context.tonicPitchClass
      ) {
        add(
          'leading-tone-resolution',
          'soft',
          [voice],
          `${voice} leaves the leading tone without resolving to the tonic`,
          impact(
            'leading-tone-resolution',
            SATB_WEIGHTS.missingLeadingToneResolution,
          ),
        );
      }
    }
  }

  const toneSet = chordTonePitchClasses(chord.root, chord.quality);
  const present = SATB_VOICES.map((voice) => currentPitchClass[voice]);
  const rootPitchClass = pitchClass(chord.root);
  const leadingToneCount = present.filter(
    (value) => value === context.leadingTonePitchClass,
  ).length;
  if (leadingToneCount >= 2) {
    add(
      'doubled-leading-tone',
      severity('doubled-leading-tone'),
      [...SATB_VOICES],
      'The leading tone is doubled',
      impact('doubled-leading-tone', SATB_WEIGHTS.doubledLeadingTone),
    );
  }
  if (toneSet.some((tone) => !present.includes(tone))) {
    add(
      'chord-completeness',
      severity('chord-completeness'),
      [...SATB_VOICES],
      'The chord is incomplete: at least one chord tone is missing',
      impact('chord-completeness', SATB_WEIGHTS.incompleteChord),
    );
  }

  const rootCount = present.filter((value) => value === rootPitchClass).length;
  add(
    'root-doubling',
    'info',
    [...SATB_VOICES],
    rootCount >= 2 ? 'The root is doubled' : 'The root is not doubled',
    rootCount >= 2 ? SATB_WEIGHTS.doubledRoot : SATB_WEIGHTS.rootNotDoubled,
  );

  const thirdInterval =
    chord.quality === 'minor' ||
    chord.quality === 'diminished' ||
    chord.quality === 'minor-seventh' ||
    chord.quality === 'diminished-seventh' ||
    chord.quality === 'half-diminished-seventh'
      ? 3
      : 4;
  const thirdPitchClass = (rootPitchClass + thirdInterval) % 12;
  if (present.filter((value) => value === thirdPitchClass).length >= 2) {
    add(
      'doubled-third',
      'soft',
      [...SATB_VOICES],
      'The chord third is doubled',
      SATB_WEIGHTS.doubledThird,
    );
  }

  add(
    'soprano-chord-tone',
    'info',
    ['soprano'],
    toneSet.includes(currentPitchClass.soprano)
      ? 'The soprano sounds a chord tone'
      : 'The soprano sounds a non-chord tone',
    toneSet.includes(currentPitchClass.soprano)
      ? SATB_WEIGHTS.sopranoChordTone
      : SATB_WEIGHTS.sopranoNonChordTone,
  );

  if (currentPitchClass.bass === rootPitchClass) {
    add(
      'root-position-bass',
      'info',
      ['bass'],
      'The bass sounds the chord root',
      SATB_WEIGHTS.rootPositionBass,
    );
  }

  if (context.isFinalSlice) {
    if (currentPitchClass.bass === context.tonicPitchClass) {
      add(
        'cadence',
        'info',
        ['bass'],
        'The final bass sounds the tonic',
        SATB_WEIGHTS.cadenceBassTonic,
      );
    }
    if (currentPitchClass.soprano === context.tonicPitchClass) {
      add(
        'cadence',
        'info',
        ['soprano'],
        'The final soprano sounds the tonic',
        SATB_WEIGHTS.cadenceSopranoTonic,
      );
    }
    if (
      previous !== undefined &&
      pitchClass(previous.chord.root) === (context.tonicPitchClass + 7) % 12 &&
      currentPitchClass.bass === context.tonicPitchClass
    ) {
      add(
        'cadence',
        'info',
        ['bass'],
        'The final bass moves from the dominant to the tonic',
        SATB_WEIGHTS.cadenceDominantToTonicBass,
      );
    }
  }

  return Object.freeze({
    findings: Object.freeze(findings),
    hardBlocked,
    scoreImpact: roundScore(
      findings.reduce((sum, finding) => sum + finding.scoreImpact, 0),
    ),
  });
}
