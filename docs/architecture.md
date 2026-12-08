# Architecture and data model

**M0 status:** the package foundation, root ESM exports, `SpelledPitch`, `ExactTime`, and structured validation errors are implemented. The pipeline and module responsibilities below remain proposed until their roadmap milestones are delivered.

## Separation of concerns

The library should expose a deterministic, platform-neutral pipeline:

```text
input validation -> melody analysis -> chord candidates
    -> bounded progression search -> instrument realization
    -> combined ranking and explanation -> export adapters
```

Harmony and arrangement must remain separate, but instrument profiles can influence the progression search. Never assume a guitar chart, organ accompaniment, and SATB setting require identical harmonic rhythm.

## Suggested types

- **Spelled pitch:** letter name, accidental (including double accidentals), octave. Keep written spelling distinct from chromatic/MIDI pitch.
- **Time:** exact rational positions/durations, or an equivalently lossless documented representation. Handle pickup measures, rests, ties and eventually tuplets.
- **Melody:** ordered monophonic events with key/mode hints, time signature, phrases, optional lyrics and stable source identifiers. Validate overlaps.
- **Chord:** notated root, quality, extensions, inversion, bass, timing, and optional user-pinned status.
- **Constraints:** typed hard restrictions and soft preferences with weights and meaningful defaults.
- **Guitar shape:** tuning, fret/string assignments, finger requirements, capo and sounding pitches.
- **SATB/organ arrangement:** independent voices; for organ, manual/pedal assignment and ergonomic limits.
- **Result:** bounded, ranked candidates with decomposed scores, rejected-constraint diagnostics and reproducibility/profile metadata.

The current public primitives and their limits are recorded in [ADR 0001](adr/0001-exact-time.md), [ADR 0002](adr/0002-spelled-pitch.md), and [ADR 0003](adr/0003-public-contract.md).

German B/H versus international B/B-flat is a notation option, not an internal pitch-system change.

## Provisional interfaces

- `analyzeMelody(melody, options)`
- `generateProgressions(melody, constraints, options)`
- `arrangeGuitar(melody, progression, profile)`
- `harmonizeSATB(melody, progression, profile)`
- `arrangeOrgan(melody, progression, profile)`
- `harmonize({ melody, target, profile, options })`

These names are candidates, not commitments. Prefer explicit result/error discriminated unions, immutable input and precise diagnostics. Public imports should be stable, ESM-first and tree-shakeable.

## Suggested directories

```text
src/core/
src/analysis/
src/harmony/
src/arrangement/
src/profiles/
src/adapters/
tests/fixtures/
docs/adr/
```

The core should have no UI, framework, file-system, browser DOM, web service or engraving dependencies. Adapters may rely on optional audited packages without imposing them on core consumers.

## ADRs to write early

Choose and document exact time encoding, pitch spelling, key/mode confidence representation, progression search method, public error contract, profile versioning, and adapter boundary. Do not settle important compatibility questions accidentally.
