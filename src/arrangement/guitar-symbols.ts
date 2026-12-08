import { classifyMelodyTones } from '../analysis/non-chord-tone.js';
import type { ToneClassification } from '../analysis/non-chord-tone.js';
import { validateMelody } from '../core/melody.js';
import type { MelodyEvent } from '../core/melody.js';
import { pitchToString } from '../core/pitch.js';
import type { SpelledPitch } from '../core/pitch.js';
import type { ExactTime } from '../core/time.js';
import { validateRecord } from '../core/validation.js';
import { validateChordSequence } from '../harmony/chord.js';
import type { TimedChord } from '../harmony/chord.js';

/** Timed chord label for a simple guitar accompaniment. */
export interface GuitarSymbolEvent {
  readonly symbol: string;
  readonly start: ExactTime;
  readonly duration: ExactTime;
}

/** Explainable note-count fit summary for the caller-supplied progression. */
export interface RealizationScore {
  readonly chordToneCount: number;
  readonly passingToneCount: number;
  readonly neighborToneCount: number;
  readonly otherToneCount: number;
  readonly fitScore: number;
}

/** A soft diagnostic for a note not explained by a chord or basic linear pattern. */
export interface OtherNonChordToneDiagnostic {
  readonly code: 'OTHER_NON_CHORD_TONE';
  readonly eventIndex: number;
  readonly chordIndex: number;
  readonly pitch: SpelledPitch;
}

/** Deterministic output that retains the melody and every supplied chord label. */
export interface GuitarSymbolRealization {
  readonly melody: readonly MelodyEvent[];
  readonly guitarSymbols: readonly GuitarSymbolEvent[];
  readonly classifications: readonly {
    readonly eventIndex: number;
    readonly chordIndex: number;
    readonly classification: ToneClassification;
  }[];
  readonly score: RealizationScore;
  readonly diagnostics: readonly OtherNonChordToneDiagnostic[];
}

const QUALITY_SUFFIX: Readonly<Record<TimedChord['quality'], string>> = {
  major: '',
  minor: 'm',
  diminished: 'dim',
  augmented: 'aug',
  sus2: 'sus2',
  sus4: 'sus4',
  'major-seventh': 'maj7',
  'dominant-seventh': '7',
  'minor-seventh': 'm7',
  'diminished-seventh': 'dim7',
  'half-diminished-seventh': 'm7b5',
};

function chordLabel(chord: TimedChord): string {
  const root = pitchToString(chord.root).replace(/-?\d+$/, '');
  return `${root}${QUALITY_SUFFIX[chord.quality]}`;
}

function countClassification(
  classifications: readonly { readonly classification: ToneClassification }[],
  kind: ToneClassification,
): number {
  return classifications.reduce(
    (count, item) => count + (item.classification === kind ? 1 : 0),
    0,
  );
}

/**
 * Validate and realize a supplied melody/chord sequence as guitar chord symbols.
 * All supplied chords are fixed inputs; this function never generates or edits harmony.
 */
export function realizeGuitarSymbols(input: unknown): GuitarSymbolRealization {
  const value = validateRecord(input, ['melody', 'chords']);
  const melody = validateMelody(value.melody);
  const chords = validateChordSequence(value.chords);
  const tones = classifyMelodyTones(melody, chords);
  const chordToneCount = countClassification(tones, 'chord-tone');
  const passingToneCount = countClassification(tones, 'passing-tone');
  const neighborToneCount = countClassification(tones, 'neighbor-tone');
  const otherToneCount = countClassification(tones, 'other');
  const weightedPoints =
    chordToneCount + (passingToneCount + neighborToneCount) * 0.75;
  const fitScore = Math.round((weightedPoints / tones.length) * 10_000) / 100;
  const diagnostics = tones
    .filter((tone) => tone.classification === 'other')
    .map((tone) =>
      Object.freeze({
        code: 'OTHER_NON_CHORD_TONE' as const,
        eventIndex: tone.eventIndex,
        chordIndex: tone.chordIndex,
        pitch: tone.pitch,
      }),
    );

  return Object.freeze({
    melody,
    guitarSymbols: Object.freeze(
      chords.map((chord) =>
        Object.freeze({
          symbol: chordLabel(chord),
          start: chord.start,
          duration: chord.duration,
        }),
      ),
    ),
    classifications: Object.freeze(
      tones.map((tone) =>
        Object.freeze({
          eventIndex: tone.eventIndex,
          chordIndex: tone.chordIndex,
          classification: tone.classification,
        }),
      ),
    ),
    score: Object.freeze({
      chordToneCount,
      passingToneCount,
      neighborToneCount,
      otherToneCount,
      fitScore,
    }),
    diagnostics: Object.freeze(diagnostics),
  });
}
