import {
  createExactTime,
  createSpelledPitch,
  generateProgressions,
  realizeGuitarSymbols,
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

if (
  pitch.letter !== 'C' ||
  duration.numerator !== 3 ||
  duration.denominator !== 4 ||
  realization.guitarSymbols[0]?.symbol !== 'C' ||
  realization.score.fitScore !== 100 ||
  progression.status !== 'success' ||
  progression.candidates.length === 0
) {
  throw new Error('ESM package import smoke test failed');
}
