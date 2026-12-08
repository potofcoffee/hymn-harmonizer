import { describe, expect, it } from 'vitest';
import { createSpelledPitch } from '../../src/core/pitch.js';
import {
  canonicalPitchClassSpelling,
  formatChordLabel,
  formatPitchClassChordLabel,
  formatPitchClassForNotation,
  formatPitchForNotation,
  parseChordLabelNotation,
} from '../../src/arrangement/guitar-labels.js';

const pitch = (letter: string, accidental: number) =>
  createSpelledPitch({ letter, accidental, octave: 4 });

describe('guitar chord label notation', () => {
  it('validates notation policy and defaults to international', () => {
    expect(parseChordLabelNotation(undefined)).toBe('international');
    expect(parseChordLabelNotation('german')).toBe('german');
    expect(() => parseChordLabelNotation('french')).toThrowError(
      'Notation must be international or german',
    );
  });

  it('keeps German B/H distinct from international B/Bb without changing pitch', () => {
    expect(formatPitchForNotation(pitch('B', 0), 'international')).toBe('B');
    expect(formatPitchForNotation(pitch('B', -1), 'international')).toBe('Bb');
    expect(formatPitchForNotation(pitch('B', 0), 'german')).toBe('H');
    expect(formatPitchForNotation(pitch('B', -1), 'german')).toBe('B');
    expect(formatPitchForNotation(pitch('A', 1), 'german')).toBe('Ais');
    expect(formatPitchForNotation(pitch('E', -1), 'german')).toBe('Es');
    expect(formatPitchForNotation(pitch('A', -1), 'german')).toBe('As');
    expect(formatPitchForNotation(pitch('B', 1), 'german')).toBe('His');
    expect(formatPitchForNotation(pitch('C', -1), 'german')).toBe('Ces');
  });

  it('spells all canonical pitch classes in both policies', () => {
    expect(
      Array.from({ length: 12 }, (_, pc) =>
        formatPitchClassForNotation(pc, 'international'),
      ),
    ).toEqual([
      'C',
      'C#',
      'D',
      'D#',
      'E',
      'F',
      'F#',
      'G',
      'G#',
      'A',
      'A#',
      'B',
    ]);
    expect(
      Array.from({ length: 12 }, (_, pc) =>
        formatPitchClassForNotation(pc, 'german'),
      ),
    ).toEqual([
      'C',
      'Cis',
      'D',
      'Es',
      'E',
      'F',
      'Fis',
      'G',
      'As',
      'A',
      'B',
      'H',
    ]);
    expect(canonicalPitchClassSpelling(10, 'german')).toEqual({
      letter: 'B',
      accidental: -1,
    });
    expect(canonicalPitchClassSpelling(11, 'german')).toEqual({
      letter: 'B',
      accidental: 0,
    });
    expect(() => canonicalPitchClassSpelling(12, 'german')).toThrowError(
      'Pitch class must be 0 through 11',
    );
  });

  it('labels spelled and pitch-class chords with the shared suffix table', () => {
    expect(formatChordLabel(pitch('C', 0), 'major', 'international')).toBe('C');
    expect(formatChordLabel(pitch('A', 0), 'minor', 'international')).toBe(
      'Am',
    );
    expect(formatChordLabel(pitch('B', -1), 'major', 'international')).toBe(
      'Bb',
    );
    expect(formatChordLabel(pitch('B', -1), 'major', 'german')).toBe('B');
    expect(formatChordLabel(pitch('B', 0), 'dominant-seventh', 'german')).toBe(
      'H7',
    );
    expect(formatPitchClassChordLabel(0, 'minor', 'german')).toBe('Cm');
    expect(formatPitchClassChordLabel(3, 'major', 'german')).toBe('Es');
    expect(formatPitchClassChordLabel(3, 'major', 'international')).toBe('D#');
  });
});
