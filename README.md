# Hymn Harmonizer

> Deterministic, explainable hymn and melody harmonization for guitar, organ, and voices.

**Status: foundation implemented.** M0 provides validated spelled pitches, exact rational time, structured input errors, and a strict ESM TypeScript package. Harmonization, chord generation, and instrument arrangements remain future work.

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

Illustrative only: **the package and functions are not implemented**.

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

This conceptual example does not settle package scope or exact-duration notation. Those decisions belong in documented ADRs before release.

## Documentation

- [Coding agent guidance](AGENTS.md)
- [Quality policy](QUALITY.md)
- [Architecture and data model](docs/architecture.md)
- [Music theory and constraints](docs/music-theory.md)
- [Algorithms](docs/algorithm.md)
- [Style and instrument profiles](docs/style-profiles.md)
- [Testing and acceptance](docs/testing.md)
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
} from '@potofcoffee/hymn-harmonizer';

const pitch = createSpelledPitch({ letter: 'C', accidental: 1, octave: 4 });
const duration = createExactTime(3, 8);
pitchToString(pitch); // 'C#4'
duration; // { numerator: 3, denominator: 8 }
```

Pitch spelling is retained independently from pitch-class comparison. Exact time is represented as a reduced safe-integer numerator and positive denominator, with explicit string serialization helpers. See [the ADRs](docs/adr/) for the chosen limits and error contract.

## Licensing

Code is licensed under **LGPL-3.0-or-later**, see [LICENSE](LICENSE). Music inputs, text, specific arrangements, samples, and generated outputs may involve separate rights. Do not commit any third-party corpus without documented provenance and adequate reuse rights.

Contributions must follow [QUALITY.md](QUALITY.md). All source comments, docs and commit messages should be in English.
