# AGENTS.md — Coding agent instructions

Read **README.md**, **QUALITY.md**, and **docs/roadmap.md** before touching source code. This is a general-purpose TypeScript music library, not a church-specific or Pfarrplaner-specific application.

## Workflow

1. Inspect repo state and branch. Preserve existing work.
2. Choose the smallest coherent roadmap milestone and state the intended API and tests.
3. Implement a vertical slice, using documented, legally reusable fixtures.
4. Execute the full available quality checks and fix actual failures; report truthfully if a check cannot run.
5. Update docs, tests, and architectural decisions together with behavior changes.
6. Make focused English commits. Do not fake successful test, CI, or musical validation results.

Do **not** implement the entire roadmap in one change. The repository currently defines intended behaviors, not implemented features.

## Hard engineering rules

- Strict TypeScript; no unbounded `any`, suppression comments or blanket lint exceptions. Any narrow exception needs justification.
- Zero lint/typecheck warnings or errors. No silent fallbacks, hidden constraint relaxations, or ignored failures.
- Pure, deterministic core with stable ranking and optional explicit seeds. Avoid network calls, mutable globals and nondeterminism.
- Validate external inputs. Bound expensive search and provide actionable errors on conflicting rules.
- Preserve exact musical durations and correct enharmonic spelling; do not conflate pitch class with notated pitch.
- Keep analysis, harmony, arrangement, profiles and adapters independent. No DOM, framework or engraving dependency in core.
- Treat *hard constraints* and *soft scores* as distinct concepts.
- Instrument profiles must validate actual physical/playability constraints.
- Respect third-party copyright and dataset licenses, including arrangements and editions.
- Tests must cover invariants, impossible conditions, edge cases and serialization round trips where relevant.

## Musical invariants

- Preserve the original melody and rhythm unless a caller explicitly requests a transformation.
- Distinguish harmonic tones, passing notes, neighbors, suspensions, and rests; do not change chords automatically at every note.
- Support key and mode ambiguity through candidates or explicit user hints; do not invent false certainty.
- Traditional SATB rules (ranges, crossing, overlapping, parallel perfect intervals, doubling, leading-tone resolution) are configurable by style; report contextual violations.
- Guitar chord symbols do not establish that a voicing is physically playable. Validate fret/string positions, tuning, capo and finger span.
- Capo selection must preserve the sounding key. German B/H is an output spelling policy, not a different sounding pitch.
- If no candidates meet the hard rules, return structured unsatisfiable diagnostics.
- Expose ranking components and stable tie-breaking, not an unexplained confidence percentage.

## Proposed module boundaries

```text
src/core/         pitch, time, validation, structured results
src/analysis/     meter, mode/key, phrases, harmonic rhythm
src/harmony/      chord candidates, constraints, search
src/arrangement/  guitar, satb, organ
src/profiles/     style and instrument rules
src/adapters/     JSON, MusicXML, ChordPro, ABC, MIDI
src/index.ts      public API
tests/fixtures/   rights-cleared examples with provenance
docs/adr/         architectural decision records
```

Adapt this structure when necessary, but document material changes.

## Implementation order

Milestone 0: Toolchain, CI, package layout and core primitives.
Milestone 1: Validated melody input and deterministic arrangement from supplied chords.
Milestone 2: Ranked automatic chord progressions.
Milestone 3: Guitar playability and capo optimization.
Milestone 4: SATB harmonization.
Milestone 5: Organ voicing and stylistic extension.
Milestone 6+: Adapters and advanced/modal harmony.

For criteria and task breakdown see [docs/roadmap.md](docs/roadmap.md). Before calling a task complete, provide the changed paths, tests actually executed, results and musical limitations. Follow [QUALITY.md](QUALITY.md) without inventing exceptions.
