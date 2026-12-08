import { createExactTime, createSpelledPitch } from '../dist/index.js';

const pitch = createSpelledPitch({ letter: 'C', accidental: 1, octave: 4 });
const duration = createExactTime(3, 4);

if (
  pitch.letter !== 'C' ||
  duration.numerator !== 3 ||
  duration.denominator !== 4
) {
  throw new Error('ESM package import smoke test failed');
}
