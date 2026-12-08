# M1 Supplied-Chord Realization Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Validate an exact-time monophonic melody and explicit chord sequence, then return a deterministic guitar chord-symbol realization with basic non-chord-tone diagnostics.

**Architecture:** Keep melody and event validation in `src/core`, chord vocabulary in `src/harmony`, local non-chord classification in `src/analysis`, and chord-symbol rendering/scoring in `src/arrangement`. The public root exports only the validated M1 contracts and realization function. Supplied chords remain hard pinned inputs; no progression search or physical guitar voicing is included.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, exact rational time and spelled pitch primitives.

**Spec:** `docs/roadmap.md` M1; detailed public choices in `docs/adr/0004-supplied-chord-realization.md`.

## Global Constraints

- Preserve original pitches, spelling, rests, order, and exact timing.
- Reject malformed, overlapping, unbounded, or uncovered sounding inputs with structured errors.
- Treat supplied chords as fixed hard choices; classify non-chord tones rather than silently changing chords.
- Keep output deterministic; do not generate progressions, fingering, capo suggestions, SATB, or organ parts.
- Maintain at least 90% statements/lines, 85% branches, and 90% function coverage.

## Review Focus

- Rests and gaps do not accidentally trigger non-chord diagnostics; test a melody containing a rest.
- Passing/neighbor detection does not cross rests or use distant events; test each pattern and a rest interruption.
- Chord gaps are only rejected when a sounding note onset is uncovered; test uncovered note and chord over rest.
- Enharmonic spellings are preserved while chord membership compares sounding pitch classes; test C-sharp against D-flat.
- Large/unsafe timing and event arrays fail before expensive work; test event-count limit and invalid rational values.

---

### Task 1: Validated melody and chord inputs

**Files:** `src/core/melody.ts`, `src/harmony/chord.ts`, corresponding `tests/core` and `tests/harmony` files.

- [ ] Write failing tests for note/rest event validation, positive durations, nonnegative ordered onsets, monophonic overlap rejection, chord quality validation, sorted non-overlapping chord segments, and input count bounds.
- [ ] Run those focused tests and confirm missing API/validation failures.
- [ ] Implement readonly validated models with field-path `ValidationError`s, using existing pitch/time factories.
- [ ] Run focused tests and confirm validation and edge cases pass.

### Task 2: Tone classification

**Files:** `src/analysis/non-chord-tone.ts`, `tests/analysis/non-chord-tone.test.ts`.

- [ ] Test chord-tone, passing-tone, neighbor-tone, other, rest interruption, and enharmonic membership.
- [ ] Verify tests fail before implementation.
- [ ] Implement deterministic onset-to-chord lookup and the four documented classifications.
- [ ] Run focused tests.

### Task 3: Guitar symbols and realization result

**Files:** `src/arrangement/guitar-symbols.ts`, `src/index.ts`, `tests/arrangement/guitar-symbols.test.ts`.

- [ ] Test canonical symbols for supported triads, suspensions, and seventh chords; exact melody preservation; pinned chord preservation; diagnostics; note-count fit score; and repeated-call equality.
- [ ] Verify tests fail before implementation.
- [ ] Implement the public `realizeGuitarSymbols` API and documented deterministic score components.
- [ ] Run focused tests and then all mandatory repository gates.

### Task 4: Documentation and delivery

**Files:** `README.md`, `docs/architecture.md`, `docs/roadmap.md`, `docs/testing.md`, `docs/adr/0004-supplied-chord-realization.md`.

- [ ] Document the current public API, M1 scope, and explicit musical/playability limitations.
- [ ] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [ ] Commit the focused M1 implementation and push the branch.
