import {
  arrangeGuitar,
  createExactTime,
  createSpelledPitch,
  generateProgressions,
  pitchClass,
  realizeGuitarSymbols,
  shapeSoundingPitchClasses,
} from '../dist/index.js';

const pitch = createSpelledPitch({ letter: 'C', accidental: 1, octave: 4 });
const melodyPitch = createSpelledPitch({
  letter: 'C',
  accidental: 0,
  octave: 4,
});
const duration = createExactTime(3, 4);
const realization = realizeGuitarSymbols({
  melody: [
    {
      kind: 'note',
      pitch: melodyPitch,
      start: createExactTime(0, 1),
      duration,
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: createExactTime(0, 1),
      duration,
    },
  ],
});
const progression = generateProgressions({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
  keyHint: {
    tonic: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
    mode: 'major',
  },
});

const arrangement = arrangeGuitar({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
});
const firstEvent = arrangement.candidates[0]?.events[0];
const soundsRequestedChord =
  firstEvent !== undefined &&
  (pitchClass(firstEvent.writtenRoot) + arrangement.candidates[0].capo) % 12 ===
    pitchClass(firstEvent.sounding.root) &&
  shapeSoundingPitchClasses(
    firstEvent.shape,
    arrangement.candidates[0].capo,
  ).includes(pitchClass(firstEvent.sounding.root));

if (
  pitch.letter !== 'C' ||
  duration.numerator !== 3 ||
  duration.denominator !== 4 ||
  realization.guitarSymbols[0]?.symbol !== 'C' ||
  realization.score.fitScore !== 100 ||
  progression.status !== 'success' ||
  progression.candidates.length === 0 ||
  arrangement.status !== 'success' ||
  !soundsRequestedChord ||
  firstEvent.shape.frets.length !== 6
) {
  throw new Error('ESM package import smoke test failed');
}
