# Architecture and data model

**M7+ status:** package foundation, root ESM exports, `SpelledPitch`, `ExactTime`, validated melody and supplied chord events, basic non-chord-tone classification, guitar chord-symbol realization, major/minor and modal key evidence, bounded diatonic/modal styled progression search, physically validated standard-tuning guitar voicings with capo and notation policies, bounded four-part SATB harmonization including a baroque profile, ergonomic organ layouts, and dependency-free ChordPro/ABC/MusicXML/MIDI adapters are implemented.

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

M1 adds `validateMelody`, `validateChordSequence`, and `realizeGuitarSymbols` at the package root. The implementation is split across `src/core/melody.ts`, `src/harmony/chord.ts`, `src/analysis/non-chord-tone.ts`, and `src/arrangement/guitar-symbols.ts`. Supplied chords are fixed inputs. Tone classification is onset-based, uses local neighboring notes only, and reports rather than repairs unexplained non-chord notes. The note-count score and unsupported cases are specified in [ADR 0004](adr/0004-supplied-chord-realization.md).

German B/H versus international B/B-flat is a notation option, not an internal pitch-system change.

M2 keeps automatic harmony selection separate from supplied-chord realization. `analysis/key-analysis.ts` validates melody and phrase evidence and ranks spelled major/minor hypotheses; `harmony/progression-search.ts` builds triad vocabularies and performs deterministic bounded beam search. It returns explicit score components and structured unsatisfiable results. See [ADR 0005](adr/0005-tonal-progression-search.md) for limits, weights, defaults, and supported grammar. Chord tone sets are centralized in `harmony/chord.ts` as `CHORD_INTERVALS` and reused by analysis, progression search and voicing.

M3 keeps instrument realization separate from harmony choice. `arrangement/guitar-shapes.ts` enumerates and validates capo-relative fret patterns from `STANDARD_TUNING`, exposing cost and transition helpers; `arrangement/guitar-labels.ts` implements international and German output spelling; `profiles/guitar-profiles.ts` holds immutable hard limits and search budgets; `arrangement/guitar-arranger.ts` runs bounded capo/shape beam search over fixed timed chords. The arranger never retimes or rewrites harmony; it merges only contiguous identical chords. See [ADR 0006](adr/0006-guitar-voicing-and-capo.md) for playability rules, capo semantics, weights and diagnostics.

M4 keeps voice leading separate from both harmony choice and guitar fingering. `harmony/chord-spelling.ts` spells chord tones with correct diatonic letters and accidentals; `profiles/satb-profiles.ts` classifies each voice-leading rule as hard, soft or disabled and holds immutable ranges and budgets; `arrangement/satb-rules.ts` evaluates one four-voice slice purely; `arrangement/satb.ts` validates fixed soprano/chord input and runs the bounded beam search. Chord tone sets remain centralized in `harmony/chord.ts`. See [ADR 0007](adr/0007-satb-voice-leading.md) for rule classification, weights, bounds and diagnostics.

M5 keeps organ ergonomics separate from SATB voice leading and guitar shapes. `profiles/organ-profiles.ts` defines manualiter, congregational and festive hard limits, rule severities and budgets; `arrangement/organ-rules.ts` evaluates one hand/pedal layout purely; `arrangement/organ.ts` validates fixed melody/chords, generates range-bounded hand and pedal candidates and runs the bounded beam search. Pedal tones are derived from the same spelled chord-tone helper as M4, but no SATB voicing is reused. See [ADR 0008](adr/0008-organ-ergonomics.md) for ranges, weights, limits and diagnostics.

M6 keeps serialization isolated from all arrangement logic. `adapters/document.ts` defines the canonical `ScoreDocument`, the 480-tick grid and shared key/label/pitch helpers; `adapters/chordpro.ts`, `adapters/abc.ts`, `adapters/musicxml.ts` and `adapters/midi.ts` each implement a paired export/parse implementation with bounded, defensive input handling. Adapters never import an arranger or a progression search. The browser smoke build enforces a 128 KiB minified / 48 KiB gzip budget. See [ADR 0009](adr/0009-adapter-boundary.md) and [docs/adapters.md](adapters.md) for mappings, lossy fields and versioning.

M7+ adds expanded languages without altering M0–M6 contracts. `analysis/modal-analysis.ts` spells and ranks eight modal scale families with raw evidence; `profiles/harmonic-profiles.ts` holds immutable grammar policies; `harmony/styled-progression-search.ts` runs a bounded deterministic beam over mode-specific chord vocabularies. The generated `TimedChord` values feed existing arrangers and adapters unchanged. An additional `baroque` SATB profile is additive to `SATB_PROFILES`. No learned ranking or network service is used. See [ADR 0010](adr/0010-expanded-musical-languages.md).

## Provisional interfaces

- `analyzeMelody(melody, options)`
- `generateProgressions(melody, constraints, options)`
- `arrangeGuitar(melody, progression, profile)` — implemented in M3 as `arrangeGuitar(input)` with a validated melody, fixed timed chords, profile, notation and optional capo/constraints.
- `harmonizeSATB(melody, progression, profile)` — implemented in M4 as `harmonizeSATB(input)` with a validated fixed soprano, timed chords, profile, key hint and explicit bounds.
- `arrangeOrgan(melody, progression, profile)` — implemented in M5 as `arrangeOrgan(input)` with a validated fixed melody, timed chords, organ profile, key hint and explicit bounds.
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
