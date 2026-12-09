# Roadmap and Codex handoff

The repo begins as a **documentation-only specification**. Treat each milestone as separately reviewable and shippable. Do not implement future stages in a single giant agent task.

## M0 — Foundation — complete

- Create TypeScript strict-mode ESM package (library-ready exports and .d.ts).
- Establish lockfile, Prettier, ESLint, Vitest or equivalent, coverage and GitHub Actions on PR/main.
- Implement minimal readonly spelled-pitch and exact-time primitives, robust schema validation and structured error types.
- Create rights-cleared original test fixtures, provenance metadata, ADRs for timing/pitch and initial public contract.
- Verify npm ci, format:check, lint (0 warnings), typecheck, test, test:coverage, build and check.
- Exit: CI green, exact timing/pitch tests and ESM import smoke test; no falsely advertised harmonization behavior.

Completed in the M0 foundation commit. The browser bundle smoke test and exact-time serialization test are also part of `npm run check`.

## M1 — Supplied-chord realization baseline — complete

- Accept a monophonic melody and explicit chord sequence with stable timing.
- Validate chord compatibility and pinned constraints, classify basic non-chord tones.
- Implement a simple guitar chord-symbol arrangement and deterministic scoring.
- Exit: end-to-end tested original melody with user-supplied chords, diagnostics, repeatability.

Completed in the M1 implementation commit. The original fixture verifies preserved melody timing, pinned chord symbols, basic tone classifications, score output, and repeatability.

## M2 — Automatic tonal chord generation

**Complete.** Major/minor evidence analysis, hard key hints, phrase endings, passing/neighbor-aware default harmonic rhythm, bounded deterministic beam search, score explanations, and structured unsatisfiable diagnostics are implemented. Original major and minor fixtures verify repeatability and melody/duration preservation. The heuristics have not received human musician review.

- Analyze major/minor with optional hints, phrase endings, harmonic rhythm.
- Generate diatonic triad progressions with cadence and passing-tone awareness.
- Implement bounded deterministic top-K search with scoring explanations and unsatisfiable errors.
- Exit: several distinct fixture phrases yield legal, musically credible alternatives with preserved melody.

## M3 — Guitar arrangements — complete

- String/fret voicing library and validation for standard tuning.
- Beginner/standard/advanced levels; configurable chord simplification and harmonic rhythm.
- Capo selection and sequence-level shape/transition optimization; German and international chord labels.
- Exit: chord symbols have physically playable shapes, and all capo suggestions preserve sounding harmony.

Completed in the M3 implementation commit. `generateGuitarShapes`, `arrangeGuitar`, immutable guitar profiles, `STANDARD_TUNING`, `GUITAR_WEIGHTS`, and both label policies are exported from the package root. The original fixture verifies playable shapes, capo sounding identity, exact timing, repeatability and serialized results. Playability is validated by fret/span/finger/string rules and tone membership, not by human musician review. See [ADR 0006](adr/0006-guitar-voicing-and-capo.md).

## M4 — SATB — complete

- Independent alto, tenor, bass generation with fixed soprano melody.
- Style-dependent hard/soft rules for range, crossing, parallel intervals, doubling, cadence and melodic motion.
- Search/score with explainable rule violations and multiple candidates.
- Exit: human-reviewed golden SATB examples, no configured hard violations.

Completed in the M4 implementation commit. `harmonizeSATB`, `spellChordTone`, immutable SATB profiles, `SATB_WEIGHTS` and the rule evaluator are exported from the package root. All ranked candidates satisfy configured hard rules; the original CC0 fixture verifies fixed soprano, exact timing, chord tones, ranges, ordering and absence of parallel perfects. **The human-reviewed golden-example exit criterion is not met**: no musician has reviewed the fixture, so automated invariant checks stand in for it and human review remains outstanding. See [ADR 0007](adr/0007-satb-voice-leading.md).

## M5 — Organ — complete

- Manualiter and manual/pedal arrangements; test ergonomic spans and pedal movement.
- Congregational settings prioritize clear melody and supportive harmony.
- Exit: playable fixture settings documented, including specific known limitations.

Completed in the M5 implementation commit. `arrangeOrgan`, immutable organ profiles, `ORGAN_WEIGHTS` and the pure organ rule evaluator are exported from the package root. The original CC0 fixture verifies fixed melody, exact timing, chord-tone pedal notes, hand ranges/spans/ordering, repeatability and serialized results. Known limitations are documented in [ADR 0008](adr/0008-organ-ergonomics.md): no registration, fingerings, toe-heel technique, ties or phrase-aware pedaling, and no organist has played or reviewed the fixture.

## M6 — Portability and adapters — complete

- Add MusicXML, ChordPro, ABC and MIDI incrementally, each with robust parsing/export tests.
- Optimize browser bundles and budgets; document public API and semver migration expectations.
- Exit: target round-trips and independent format validation where practical.

Completed in the M6 implementation commit. All four adapters pair `exportX`/`parseX` around a validated canonical `ScoreDocument` on a 480-ticks-per-quarter grid, with defensive bounds and exact round trips in the supported subsets. The original CC0 fixture verifies cross-format round trips and downstream arrangement use. Browser bundles are budgeted at 128 KiB minified / 48 KiB gzip. No third-party validator or human review has been performed; see [ADR 0009](adr/0009-adapter-boundary.md) and [docs/adapters.md](adapters.md) for mappings, lossy fields and semver expectations.

## M7+ — Expanded musical languages — complete

- Modal and historical melodies, richer tonal grammar, modern pop/worship profiles, advanced arrangement profiles.
- Optional learned ranking may be researched but must never become a required cloud dependency.
- Exit: profile-specific reviewed fixtures and documented compatibility.

Completed in the M7+ implementation commit. `analyzeModalCandidates` ranks eight spelled modes with raw evidence; `generateStyledProgressions` and `HARMONIC_PROFILES` add diatonic, modal, romantic, pop-worship and baroque grammars; an additive `baroque` SATB profile makes leading-tone resolution hard. All new APIs are bounded, deterministic and dependency-free; no learned ranking or cloud service is required. The original CC0 modal fixture verifies automated profile compatibility and downstream arrangement/adapter use. **The human-reviewed golden-fixture exit criterion is not met**: no musician has reviewed the results, and compatibility claims are limited to the documented automated invariants. See [ADR 0010](adr/0010-expanded-musical-languages.md).

## Starting instructions for Codex

**All roadmap milestones are implemented.** Future work requires a new roadmap entry, an ADR and a migration note before changing the established harmony, arrangement or adapter contracts. Human review of musical fixtures remains outstanding.

## Deliberate open decisions

- Exact-time representation and duration serialization.
- Musical pitch spelling/temperament scope (12-TET initially recommended).
- npm package scope and exports, release mechanism, minimum Node versions.
- Key/mode inference confidence and manual override semantics.
- Chord representation, inversions, enharmonics and Roman numerals.
- Search implementation and initial profile weights.
- Copyright-cleared evaluation corpus and human-review procedure.

Decide these in ADRs with alternatives, consequences and tested migration plan; avoid silently hardcoding long-term public behavior.
