# Hymn Harmonizer

> Deterministic, explainable hymn and melody harmonization for guitar, organ, and voices.

**Status: M7+ expanded musical languages implemented.** The library provides strict ESM TypeScript exports, spelled-pitch and exact-time primitives, validated melody and supplied chord inputs, deterministic guitar chord-symbol realization, major/minor and modal key evidence, bounded ranked diatonic/modal progression search with style profiles, physically validated standard-tuning guitar shapes with capo and notation policies, bounded four-part SATB harmonization, ergonomic organ layouts, and dependency-free ChordPro, ABC, MusicXML and MIDI round-trip adapters. No learned or cloud service is required.

Hymn Harmonizer aims to be a reusable, platform-independent TypeScript library that takes a monophonic melody, optional chord hints and musical constraints, generates ranked harmonic progressions, and produces playable instrument-specific arrangements. The library is not tied to any hymnal, denomination, notation engine, website, or application.

## Goals

- Generate chords from melodies or realize a user-supplied chord progression.
- Offer guitar accompaniments: simplified chord symbols, playable shapes, transposition, and capo optimization.
- Produce traditional four-part SATB harmonizations and playable organ accompaniments.
- Support tonal music initially, with modal and historical traditions in later releases.
- Return several ranked candidates with explainable scoring and constraint diagnostics.
- Keep results deterministic and reproducible, without mandatory cloud or AI services.
- Run in Node.js and browsers with a small, framework-independent public API.
- Support interoperable JSON, and eventually MusicXML, ChordPro, ABC and MIDI through adapters.

## Boundaries

This is **not** an optical music recognition tool, audio transcription engine, notation renderer, DAW, or product-specific UI. Musical output requires review; algorithmic correctness does not guarantee artistic quality. A published arrangement must not be copied merely because its underlying hymn melody is old.

## Proposed pipeline

```text
Melody + optional chords/key/mode/phrases
     -> validation and musical analysis
     -> harmonic-rhythm and progression candidates
     -> bounded, deterministic search and ranking
     -> instrument-specific arrangements
        guitar | SATB | organ
     -> structured output + diagnostics + format adapters
```

Harmonic **analysis**, **chord choice**, **voice leading / fingering**, and **serialization** are separate responsibilities. An organ and a guitar arrangement need not share identical harmonic rhythms or chord vocabularies. Consumers may pin harmonies rather than regenerate them.

## Possible future API

The broad `harmonize` orchestration API remains illustrative; the package does not implement that function.

```ts
import { harmonize } from '@potofcoffee/hymn-harmonizer';

const result = harmonize({
  melody: {
    key: { tonic: 'C', mode: 'major' },
    meter: { numerator: 4, denominator: 4 },
    events: [
      { pitch: 'E4', start: '0', duration: '1' },
      { pitch: 'G4', start: '1', duration: '1' },
      { pitch: 'A4', start: '2', duration: '1' },
      { pitch: 'G4', start: '3', duration: '1' },
    ],
  },
  target: 'guitar',
  profile: 'simple',
  options: { maxCandidates: 3, seed: 1 },
});
```

This conceptual example does not describe the implemented API's exact input shape. See the M2 example below.

## Documentation

- [Coding agent guidance](AGENTS.md)
- [Quality policy](QUALITY.md)
- [Architecture and data model](docs/architecture.md)
- [Music theory and constraints](docs/music-theory.md)
- [Algorithms](docs/algorithm.md)
- [Style and instrument profiles](docs/style-profiles.md)
- [Testing and acceptance](docs/testing.md)
- [Format adapters](docs/adapters.md)
- [Roadmap / Codex handoff](docs/roadmap.md)
- [Research and dependency evaluation](docs/research.md)

## Development

Requires Node.js 20 or newer. Run `npm ci`, then `npm run check` for formatting, lint, typecheck, tests, coverage and build. `npm run build` also imports the emitted ESM package as a smoke test.

### Current public API

```ts
import {
  createExactTime,
  createSpelledPitch,
  pitchToString,
  realizeGuitarSymbols,
} from '@potofcoffee/hymn-harmonizer';

const pitch = createSpelledPitch({ letter: 'C', accidental: 1, octave: 4 });
const zero = createExactTime(0, 1);
const quarter = createExactTime(1, 4);
pitchToString(pitch); // 'C#4'

const result = realizeGuitarSymbols({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: zero,
      duration: quarter,
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: zero,
      duration: quarter,
    },
  ],
});
result.guitarSymbols[0]?.symbol; // 'C'
result.score.fitScore; // 100
```

Pitch spelling is retained independently from pitch-class comparison. Exact time is represented as a reduced safe-integer numerator and positive denominator. Supplied-chord realization preserves supplied symbols and reports tone classifications, fit score, and diagnostics. Automatic progression generation analyzes major/minor evidence, accepts hard key hints and phrase endings, avoids default changes on recognized passing/neighbor tones, and returns bounded alternatives with decomposed scores. Its scoring is a documented heuristic, not confidence or a claim of artistic quality. Generated harmony is limited to diatonic triads (with a raised leading-tone dominant vocabulary in minor); it does not infer suspensions, richer harmonic grammar, or stylistic correctness. M1 chord symbols alone do not imply playable guitar fingering; M3 adds separately validated fret/string shapes. See [the ADRs](docs/adr/) for data, score and error contracts.

```ts
import {
  createExactTime,
  createSpelledPitch,
  generateProgressions,
} from '@potofcoffee/hymn-harmonizer';

const result = generateProgressions({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'G', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: createExactTime(1, 1),
      duration: createExactTime(1, 1),
    },
  ],
  keyHint: {
    tonic: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
    mode: 'major',
  },
});

if (result.status === 'success') {
  result.candidates[0]?.score; // melody fit, key evidence, cadence and change penalty
}
```

Search defaults and score weights are specified in [ADR 0005](docs/adr/0005-tonal-progression-search.md). No human musician review has been performed for M2 fixtures; they verify invariants and repeatability only.

### Guitar voicings and capo

```ts
import {
  arrangeGuitar,
  createExactTime,
  createSpelledPitch,
} from '@potofcoffee/hymn-harmonizer';

const result = arrangeGuitar({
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
  profile: 'simple',
  notation: 'german',
});

if (result.status === 'success') {
  const event = result.candidates[0]?.events[0];
  event?.shapeLabel; // canonical label of the played shape
  event?.soundingLabel; // caller's spelled sounding chord
  result.candidates[0]?.capo; // 0–7 for the simple profile
}
```

The arranger never changes sounding harmony: `(writtenRoot pitch class + capo) % 12 === soundingRoot pitch class` for every event. Shapes are enumerated from standard tuning with explicit fret, span, finger-count and string-count limits; a chord with no playable shape returns an `unsatisfiable` diagnostic. Weights, profile limits and German/international spelling are specified in [ADR 0006](docs/adr/0006-guitar-voicing-and-capo.md). The M3 fixture is an automated invariant check, not musician-reviewed.

### SATB four-part harmony

```ts
import {
  harmonizeSATB,
  createExactTime,
  createSpelledPitch,
} from '@potofcoffee/hymn-harmonizer';

const result = harmonizeSATB({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'E', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(2, 1),
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: createExactTime(0, 1),
      duration: createExactTime(2, 1),
    },
  ],
  keyHint: {
    tonic: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
    mode: 'major',
  },
  profile: 'traditional',
});

if (result.status === 'success') {
  const event = result.candidates[0]?.events[0];
  [event?.soprano, event?.alto, event?.tenor, event?.bass];
  result.candidates[0]?.score.total;
  result.candidates[0]?.violations; // soft rule findings with voice pairs
}
```

The soprano and chord timing are fixed inputs. Rules are classified as hard, soft or disabled by the `simple`, `traditional` and `strict` profiles; hard violations are pruned and an impossible input returns structured `unsatisfiable` diagnostics. Score weights, rule classification and limitations are specified in [ADR 0007](docs/adr/0007-satb-voice-leading.md). The M4 fixture verifies invariants and repeatability only; no human musician review has been performed.

### Organ layouts

```ts
import {
  arrangeOrgan,
  createExactTime,
  createSpelledPitch,
} from '@potofcoffee/hymn-harmonizer';

const result = arrangeOrgan({
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(2, 1),
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: createExactTime(0, 1),
      duration: createExactTime(2, 1),
    },
  ],
  profile: 'congregational',
});

if (result.status === 'success') {
  const event = result.candidates[0]?.events[0];
  event?.rightHand; // melody stays highest here
  event?.leftHand; // chord tones inside a checked hand span
  event?.pedal; // chord tone or null for manualiter
}
```

The `manualiter` profile never emits a pedal; `congregational` keeps the melody alone in the right hand, and `festive` allows richer manual voicings. Hand ranges and spans, melody position, chord-tone membership and pedal movement are hard ergonomic limits; impossible inputs return `unsatisfiable` diagnostics. Weights, profiles and limitations are specified in [ADR 0008](docs/adr/0008-organ-ergonomics.md). The M5 fixture verifies invariants only; no organist has played or reviewed it.

### Format adapters

`validateScoreDocument` wraps a title, melody, timed chords and optional key/meter hints. `exportChordPro`/`parseChordPro`, `exportAbc`/`parseAbc`, `exportMusicXml`/`parseMusicXml` and `exportMidi`/`parseMidi` round-trip that document on a shared 480-ticks-per-quarter grid. Parsers are bounded and reject DTDs, unknown entities, running MIDI status and malformed input; unrepresentable durations are rejected rather than rounded. See [docs/adapters.md](docs/adapters.md) and [ADR 0009](docs/adr/0009-adapter-boundary.md) for mappings, lossy fields, browser budgets and semver expectations. Fixtures verify format round trips only; no third-party validator or human review has been used.

### Modal and styled harmony

```ts
import {
  createExactTime,
  createSpelledPitch,
  generateStyledProgressions,
} from '@potofcoffee/hymn-harmonizer';

const melody = [
  {
    kind: 'note',
    pitch: createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 }),
    start: createExactTime(0, 1),
    duration: createExactTime(1, 1),
  },
];
const result = generateStyledProgressions({
  melody,
  profile: 'modal',
  keyHint: {
    tonic: createSpelledPitch({ letter: 'D', accidental: 0, octave: 4 }),
    mode: 'dorian',
  },
});
```

`analyzeModalCandidates` ranks eight spelled modes (including harmonic minor) with raw, inspectable evidence. `generateStyledProgressions` adds immutable `diatonic`, `modal`, `romantic`, `pop-worship` and `baroque` grammars; the romantic profile adds diatonic sevenths and secondary dominants, pop/worship prefers an I–V–vi–IV loop, and baroque emphasizes dominant-to-tonic cadences. The new `baroque` SATB profile makes leading-tone resolution hard. All APIs are additive, bounded, deterministic and free of learned/cloud ranking. See [ADR 0010](docs/adr/0010-expanded-musical-languages.md); fixtures verify automated compatibility only, not musician review.

## Licensing

Code is licensed under **LGPL-3.0-or-later**, see [LICENSE](LICENSE). Music inputs, text, specific arrangements, samples, and generated outputs may involve separate rights. Do not commit any third-party corpus without documented provenance and adequate reuse rights.

Contributions must follow [QUALITY.md](QUALITY.md). All source comments, docs and commit messages should be in English.
