export { ValidationError } from './core/errors.js';
export type { CoreErrorCode } from './core/errors.js';
export { validateMelody } from './core/melody.js';
export type { MelodyEvent, MelodyNote, MelodyRest } from './core/melody.js';
export {
  createSpelledPitch,
  pitchToString,
  samePitchClass,
} from './core/pitch.js';
export type { Accidental, PitchLetter, SpelledPitch } from './core/pitch.js';
export {
  addExactTime,
  compareExactTime,
  createExactTime,
  exactTimeFromString,
  exactTimeToString,
  subtractExactTime,
} from './core/time.js';
export type { ExactTime } from './core/time.js';
export { validateRecord } from './core/validation.js';
export { validateChordSequence } from './harmony/chord.js';
export type { ChordQuality, TimedChord } from './harmony/chord.js';
export { analyzeKeyCandidates } from './analysis/key-analysis.js';
export type {
  KeyAnalysisCandidate,
  TonalKeyHint,
  TonalMode,
} from './analysis/key-analysis.js';
export { generateProgressions } from './harmony/progression-search.js';
export type {
  PinnedChordHint,
  ProgressionCandidate,
  ProgressionGenerationResult,
  ProgressionGenerationSuccess,
  ProgressionGenerationUnsatisfiable,
  ProgressionScore,
  ProgressionSearchOptions,
  ProgressionSearchStats,
  UnsatisfiableDiagnostic,
} from './harmony/progression-search.js';
export { realizeGuitarSymbols } from './arrangement/guitar-symbols.js';
export type {
  GuitarSymbolEvent,
  GuitarSymbolRealization,
  OtherNonChordToneDiagnostic,
  RealizationScore,
} from './arrangement/guitar-symbols.js';
