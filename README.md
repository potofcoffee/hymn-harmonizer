# Hymn Harmonizer

> Deterministic, explainable hymn and melody harmonization for guitar, organ, and voices.

**Status: design phase.** The capabilities below describe the proposed library, not working features.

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
import { harmonize } from "@potofcoffee/hymn-harmonizer";

const result = harmonize({
  melody: {
    key: { tonic: "C", mode: "major" },
    meter: { numerator: 4, denominator: 4 },
    events: [
      { pitch: "E4", start: "0", duration: "1" },
      { pitch: "G4", start: "1", duration: "1" },
      { pitch: "A4", start: "2", duration: "1" },
      { pitch: "G4", start: "3", duration: "1" },
    ],
  },
  target: "guitar",
  profile: "simple",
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

The repository is documentation-only at initialization. Codex should establish a strict TypeScript/ESM toolchain, test runner, formatting, linting, coverage and CI in milestone 0. Once implemented, the expected commands are `npm ci`, `npm run check`, `npm test`, and `npm run build`. Do not claim these work before tooling exists.

## Licensing

Code is licensed under **LGPL-3.0-or-later**, see [LICENSE](LICENSE). Music inputs, text, specific arrangements, samples, and generated outputs may involve separate rights. Do not commit any third-party corpus without documented provenance and adequate reuse rights.

Contributions must follow [QUALITY.md](QUALITY.md). All source comments, docs and commit messages should be in English.
