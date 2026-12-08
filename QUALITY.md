# QUALITY.md — Engineering and musical quality gates

These rules apply to human and automated contributions. Quality claims must be supported by checks actually run.

## Definition of done

A change is done only when the behavior is specified, edge and negative cases are tested, checks pass, public API documentation is updated, and musical behavior has been evaluated using relevant legal fixtures. Compiling is not proof of musical correctness.

## TypeScript and architecture

- Strict TypeScript, including `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` when the toolchain is introduced.
- Avoid `any`, unchecked assertions, `@ts-ignore`, broad lint disables, unused code, circular dependencies, and hidden mutable state.
- Favor readonly domain models, discriminated unions, precise errors, meaningful TSDoc and small exported APIs.
- Keep musical analysis, chord selection, voicing, profile policies, and format adapters separate.
- Keep core deterministic and usable in both Node.js and browser bundlers.
- Centralize and document numeric weights. Bound time, memory, beam width and input size.
- Preserve backward compatibility with semver; use ADRs for material architecture and API decisions.

## Mandatory scripts and CI

Codex must create and keep working equivalent scripts:

| Command                 | Gate                                |
| ----------------------- | ----------------------------------- |
| `npm run format:check`  | All supported code/docs formatted   |
| `npm run lint`          | Zero errors and warnings            |
| `npm run typecheck`     | Strict compilation passes           |
| `npm run test`          | Unit and integration suites pass    |
| `npm run test:coverage` | Coverage thresholds enforced        |
| `npm run build`         | ESM library and types build         |
| `npm run check`         | All mandatory checks in one command |

CI must use a lockfile, `npm ci` and run on PRs and main pushes. Add runtime import and browser-bundle smoke tests when distribution exists. Never bypass a failing gate.

Initial minimum code coverage: **90% statements, 90% lines, 85% branches and 90% functions** for first-party TypeScript (generated code only may be excluded with justification). These are floors, not substitutes for musically meaningful tests.

## Test methodology

- Unit: spelled pitch, accidental, octave, interval, rational duration, key/mode, chord symbol, transposition.
- Property tests: exact duration preservation, stable ranking, reversible transposition where spelling permits, deterministic outputs.
- Integration: melody → progression → arrangement → serializable result.
- Golden musical fixtures: human-reviewed examples of good/bad results and documented expected rule diagnostics.
- Negative cases: rests, pickups, ties, chromaticism, modal ambiguity, illegal notes, contradictory pinned chords, impossible voicings and long inputs.
- Runtime: browser and Node compatibility; adapter round trips with independent readers when practical.

## Musical correctness

- **Hard constraints** cause explicit rejection; never relax without an opt-in and diagnostic.
- **Soft constraints** contribute to documented weighted scores and are separately inspectable.
- Preserve melody and rhythmic structure unless requested otherwise.
- Avoid harmonic changes triggered solely by passing or neighboring notes.
- SATB rules (ranges, crossings, parallels, voice leaps, doubling, dissonance and resolution) are contextual, profile-dependent and tested.
- Guitar chords need playable forms, not only labels; test tuning, capo, fret span and transitions.
- Treat historical/modal melodies using suitable rules; do not force every tune into major/minor functional harmony.
- Preserve pitch spelling semantics and distinguish sounding chords from written guitar shapes.

## Security, licensing and release integrity

- Defensive parsers with size/complexity limits; disable unsafe external entity resolution where applicable.
- No required runtime network/telemetry/cloud calls. Minimize and audit dependencies.
- Track sample provenance: composer, text/arranger source, edition, license and modifications. An old tune does not make a modern arrangement public domain.
- Source is LGPL-3.0-or-later. Review compatibility and preserve attribution. Generated output rights require separate consideration.
- English documentation, source comments, code review descriptions and commit messages.
- No claim of production readiness or passing checks unless verified.
