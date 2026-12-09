export { ValidationError } from './core/errors.js';
export type { CoreErrorCode } from './core/errors.js';
export { validateMelody } from './core/melody.js';
export type { MelodyEvent, MelodyNote, MelodyRest } from './core/melody.js';
export {
  NATURAL_SEMITONES,
  createSpelledPitch,
  pitchClass,
  pitchHeight,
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
export {
  CHORD_TONE_DIATONIC_STEPS,
  chordTonePitchClasses,
  spellChordTone,
} from './harmony/chord-spelling.js';
export { analyzeKeyCandidates } from './analysis/key-analysis.js';
export type {
  KeyAnalysisCandidate,
  TonalKeyHint,
  TonalMode,
} from './analysis/key-analysis.js';
export {
  analyzeModalCandidates,
  spellModalScale,
} from './analysis/modal-analysis.js';
export type {
  ModalKeyCandidate,
  ModalKeyHint,
  ModalMode,
} from './analysis/modal-analysis.js';
export {
  HARMONIC_PROFILES,
  HARMONIC_WEIGHTS,
  getHarmonicProfile,
  parseHarmonicProfileName,
} from './profiles/harmonic-profiles.js';
export type {
  HarmonicProfile,
  HarmonicProfileName,
} from './profiles/harmonic-profiles.js';
export { generateStyledProgressions } from './harmony/styled-progression-search.js';
export type {
  StyledCandidate,
  StyledProgressionResult,
  StyledScore,
  StyledSearchOptions,
  StyledSearchStats,
  StyledSuccess,
  StyledUnsatisfiable,
  StyledUnsatisfiableDiagnostic,
} from './harmony/styled-progression-search.js';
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
export { harmonizeSATB } from './arrangement/satb.js';
export type {
  SatbCandidate,
  SatbEvent,
  SatbOptions,
  SatbResult,
  SatbScore,
  SatbSearchStats,
  SatbSuccess,
  SatbUnsatisfiable,
  SatbUnsatisfiableDiagnostic,
  SatbViolation,
} from './arrangement/satb.js';
export { SATB_VOICES, evaluateSatbRules } from './arrangement/satb-rules.js';
export type {
  SatbEvaluation,
  SatbFindingCode,
  SatbRuleContext,
  SatbRuleFinding,
  SatbVoicing,
} from './arrangement/satb-rules.js';
export {
  SATB_PROFILES,
  SATB_WEIGHTS,
  getSatbProfile,
  parseSatbProfileName,
} from './profiles/satb-profiles.js';
export type {
  SatbProfile,
  SatbProfileName,
  SatbRange,
  SatbRuleName,
  SatbRuleSeverity,
  SatbVoice,
} from './profiles/satb-profiles.js';
export { arrangeOrgan } from './arrangement/organ.js';
export type {
  OrganCandidate,
  OrganEvent,
  OrganOptions,
  OrganResult,
  OrganScore,
  OrganSearchStats,
  OrganSuccess,
  OrganUnsatisfiable,
  OrganUnsatisfiableDiagnostic,
  OrganViolation,
} from './arrangement/organ.js';
export { evaluateOrganRules } from './arrangement/organ-rules.js';
export type {
  OrganEvaluation,
  OrganFindingCode,
  OrganLayout,
  OrganRuleContext,
  OrganRuleFinding,
  OrganVoice,
} from './arrangement/organ-rules.js';
export {
  ORGAN_PROFILES,
  ORGAN_WEIGHTS,
  getOrganProfile,
  parseOrganProfileName,
} from './profiles/organ-profiles.js';
export type {
  OrganProfile,
  OrganProfileName,
  OrganRange,
  OrganRuleName,
  OrganRuleSeverity,
} from './profiles/organ-profiles.js';
export {
  ADAPTER_TICKS_PER_QUARTER,
  abcToKey,
  exactTimeToTicks,
  formatChordSymbol,
  formatExactTime,
  formatPitchName,
  keyFromFifths,
  keyToAbc,
  keyToFifths,
  parseChordSymbol,
  parseExactTimeText,
  parsePitchName,
  ticksToExactTime,
  validateScoreDocument,
} from './adapters/document.js';
export type {
  AdapterKeyHint,
  AdapterMeter,
  ScoreDocument,
} from './adapters/document.js';
export { exportChordPro, parseChordPro } from './adapters/chordpro.js';
export { exportAbc, parseAbc } from './adapters/abc.js';
export {
  exportMusicXml,
  parseMusicXml,
  parseXml,
} from './adapters/musicxml.js';
export type { XmlNode } from './adapters/musicxml.js';
export { exportMidi, parseMidi } from './adapters/midi.js';
