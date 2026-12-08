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
} from './core/time.js';
export type { ExactTime } from './core/time.js';
export { validateRecord } from './core/validation.js';
export { validateChordSequence } from './harmony/chord.js';
export type { ChordQuality, TimedChord } from './harmony/chord.js';
export { realizeGuitarSymbols } from './arrangement/guitar-symbols.js';
export type {
  GuitarSymbolEvent,
  GuitarSymbolRealization,
  OtherNonChordToneDiagnostic,
  RealizationScore,
} from './arrangement/guitar-symbols.js';
