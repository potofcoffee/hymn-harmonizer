# M2 Tonal Progression Search Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add ranked major/minor key analysis and bounded deterministic top-K diatonic triad progression generation from validated melodies.

**Architecture:** Keep key evidence in `src/analysis`, diatonic chord vocabulary and search constraints in `src/harmony`, and exact progression serialization in a focused helper. Preserve M1 APIs. Public generation returns ranked candidates with score components or structured unsatisfiable diagnostics. No arrangement algorithms are included.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, exact rational time, spelled pitch, M1 melody/chord validators.

**Spec:** `docs/roadmap.md` M2; decisions in `docs/adr/0005-tonal-progression-search.md`.

## Global Constraints

- Only major/minor analysis and diatonic triads; preserve melody and exact timing.
- Hard key hints and pinned chords never silently relax.
- Passing/neighbor onsets do not trigger default chord changes.
- Beam/search/candidate inputs are explicitly bounded and stable.
- Score weights and tie-breaking are documented and exposed.
- Existing M0/M1 public API behavior stays intact.

## Review Focus

- Enharmonic spellings keep sounding-key membership separate from written output; test hinted Db and C-sharp spelling.
- Passing/neighbor notes do not force default chord changes; test both against an explicit change-point override.
- Minor dominant uses the leading tone while key evidence still accepts natural-minor pitches; test V-i and a natural-minor fixture.
- Contradictory pinned chords return unsatisfiable diagnostics and never relax; test two conflicting pins at the same onset.
- Search bounds reject instead of truncating; test event, point, beam-width, and candidate limits.

---

### Task 1: Key candidate analysis

**Files:** `src/analysis/key-analysis.ts`, `tests/analysis/key-analysis.test.ts`.

- [x] Test major/minor candidate evidence, phrase tonic endings, stable ties, explicit key hints, and invalid hints.
- [x] Run focused tests to confirm missing API/failing expectations.
- [x] Implement key spelling, major/natural-minor evidence, and hint validation.
- [x] Run focused tests.

### Task 2: Harmonic positions, chord vocabulary, and search

**Files:** `src/analysis/non-chord-tone.ts`, `src/harmony/progression-search.ts`, exact-time helper if needed, corresponding tests.

- [x] Test ornament-excluded harmonic positions, exact explicit points, deterministic bounds, and pinned-hint constraints.
- [x] Run focused tests to verify failure before implementation.
- [x] Implement deterministic beam search and score components with structured unsatisfiable results.
- [x] Run focused tests.

### Task 3: Public API, fixtures, and delivery

**Files:** `src/index.ts`, `README.md`, `docs/architecture.md`, `docs/algorithm.md`, `docs/music-theory.md`, `docs/roadmap.md`, `docs/testing.md`, `docs/adr/0005-tonal-progression-search.md`, original fixtures and integration tests.

- [x] Test multiple distinct original phrases, melody preservation, cadence, pinned constraints, and JSON round trips.
- [x] Document API, weights, limits, and musical limitations.
- [x] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [ ] Commit and push the focused M2 implementation.
