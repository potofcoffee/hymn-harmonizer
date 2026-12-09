import {
  arrangeGuitar,
  arrangeOrgan,
  createExactTime,
  exportAbc,
  exportChordPro,
  exportMidi,
  exportMusicXml,
  parseAbc,
  parseChordPro,
  parseMidi,
  parseMusicXml,
  createSpelledPitch,
  analyzeModalCandidates,
  generateProgressions,
  generateStyledProgressions,
  harmonizeSATB,
  pitchClass,
  pitchHeight,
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

const satb = harmonizeSATB({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'E', accidental: 0, octave: 4 }),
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
const firstSatbEvent = satb.candidates[0]?.events[0];
const organ = arrangeOrgan({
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
const firstOrganEvent = organ.candidates[0]?.events[0];
const modalKey = {
  tonic: createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 }),
  mode: 'dorian',
};
const modalCandidates = analyzeModalCandidates({
  melody: [
    {
      kind: 'note',
      pitch: modalKey.tonic,
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
  keyHint: modalKey,
});
const styled = generateStyledProgressions({
  melody: [
    {
      kind: 'note',
      pitch: modalKey.tonic,
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
  keyHint: modalKey,
  profile: 'modal',
});
const adapterScore = {
  title: 'Smoke',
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
};
const adapterResults = [
  parseChordPro(exportChordPro(adapterScore)),
  parseAbc(exportAbc(adapterScore)),
  parseMusicXml(exportMusicXml(adapterScore)),
  parseMidi(exportMidi(adapterScore)),
];
const adaptersRoundTrip = adapterResults.every(
  (score) =>
    score.melody.length === 1 &&
    score.chords.length === 1 &&
    score.melody[0].pitch.letter === 'C',
);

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
  firstEvent.shape.frets.length !== 6 ||
  satb.status !== 'success' ||
  firstSatbEvent === undefined ||
  firstSatbEvent.soprano.letter !== 'E' ||
  !(
    pitchHeight(firstSatbEvent.soprano) >= pitchHeight(firstSatbEvent.alto) &&
    pitchHeight(firstSatbEvent.alto) >= pitchHeight(firstSatbEvent.tenor) &&
    pitchHeight(firstSatbEvent.tenor) >= pitchHeight(firstSatbEvent.bass)
  ) ||
  organ.status !== 'success' ||
  firstOrganEvent === undefined ||
  firstOrganEvent.melody.letter !== 'C' ||
  firstOrganEvent.rightHand.at(-1)?.letter !== 'C' ||
  !(
    Math.min(
      ...firstOrganEvent.rightHand.map((pitch) => Number(pitchHeight(pitch))),
    ) >=
    Math.max(
      ...firstOrganEvent.leftHand.map((pitch) => Number(pitchHeight(pitch))),
    )
  ) ||
  !adaptersRoundTrip ||
  modalCandidates.length !== 1 ||
  modalCandidates[0]?.mode !== 'dorian' ||
  styled.status !== 'success' ||
  styled.candidates.length === 0
) {
  throw new Error('ESM package import smoke test failed');
}
