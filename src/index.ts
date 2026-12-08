export { ValidationError } from './core/errors.js';
export type { CoreErrorCode } from './core/errors.js';
export { validateMelody } from './core/melody.js';
export type { MelodyEvent, MelodyNote, MelodyRest } from './core/melody.js';
export {
  createSpelledPitch,
  pitchClass,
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
export { CHORD_INTERVALS, validateChordSequence } from './harmony/chord.js';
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
export {
  DEFAULT_SHAPE_CONSTRAINTS,
  GUITAR_WEIGHTS,
  STANDARD_TUNING,
  generateGuitarShapes,
  generateShapesForPitchClass,
  guitarTransitionCost,
  parseShapeConstraints,
  shapeSoundingPitchClasses,
} from './arrangement/guitar-shapes.js';
export type {
  GuitarShape,
  GuitarShapeConstraints,
  GuitarTuning,
} from './arrangement/guitar-shapes.js';
export {
  QUALITY_SUFFIX,
  canonicalPitchClassSpelling,
  formatChordLabel,
  formatPitchClassChordLabel,
  formatPitchClassForNotation,
  formatPitchForNotation,
  parseChordLabelNotation,
} from './arrangement/guitar-labels.js';
export type {
  ChordLabelNotation,
  PitchClassSpelling,
} from './arrangement/guitar-labels.js';
export {
  GUITAR_PROFILES,
  getGuitarProfile,
  parseGuitarProfileName,
} from './profiles/guitar-profiles.js';
export type {
  GuitarProfile,
  GuitarProfileName,
} from './profiles/guitar-profiles.js';
export { arrangeGuitar } from './arrangement/guitar-arranger.js';
export type {
  GuitarArrangementCandidate,
  GuitarArrangementOptions,
  GuitarArrangementResult,
  GuitarArrangementScore,
  GuitarArrangementSearchStats,
  GuitarArrangementSuccess,
  GuitarArrangementUnsatisfiable,
  GuitarChordEvent,
  GuitarUnsatisfiableCode,
  GuitarUnsatisfiableDiagnostic,
} from './arrangement/guitar-arranger.js';
