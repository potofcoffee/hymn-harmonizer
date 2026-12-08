# M3 Guitar Arrangements Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add physically validated standard-tuning guitar voicings, profile-driven playability limits, bounded deterministic capo and shape/transition optimization, and German/international chord labels without changing harmony generation or earlier APIs.

**Architecture:** Keep exact-time/spelled-pitch core untouched. Put the fretboard voicing library in `src/arrangement/guitar-shapes.ts`, notation policy in `src/arrangement/guitar-labels.ts`, profile hard limits and budgets in `src/profiles/guitar-profiles.ts`, and sequence search in `src/arrangement/guitar-arranger.ts`. Centralize chord intervals in `src/harmony/chord.ts`. Keep guitar work separate from SATB, organ and adapters.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, M0 exact rational time, spelled pitch, M1 melody/chord validators.

**Spec:** `docs/roadmap.md` M3; decisions in `docs/adr/0006-guitar-voicing-and-capo.md`.

## Global Constraints

- Standard tuning only (E2 A2 D3 G3 B3 E4, low to high); shape frets are capo-relative and validated.
- Every emitted shape must sound only chord tones and include the chord root; hard playability limits are never silently relaxed.
- Capo never changes sounding harmony: `(shapeRootPitchClass + capo) % 12 === soundingRootPitchClass`.
- German B/H is a label spelling policy only; it never changes pitch classes.
- Harmonic rhythm is preserved exactly; only adjacent identical chords may be merged, never invented or removed.
- Bounded enumeration/beam/candidate counts, stable tie-breaks, no randomness, frozen outputs.
- Existing M0/M1/M2 public behavior stays intact.

## Review Focus

- Playability bounds (fret, span, finger count, minimum strings) and impossible shapes produce structured unsatisfiable diagnostics.
- Capo suggestions preserve sounding pitch classes and enharmonic spelling of the sounding root.
- German/international labels distinguish B (B-flat) from H (B natural) without changing pitch.
- Sequence optimization is deterministic and does not rewrite chord timing or harmony.
- Search/input bounds reject instead of truncating.

---

### Task 1: Voicing library and profiles

**Files:** `src/arrangement/guitar-shapes.ts`, `src/profiles/guitar-profiles.ts`, `src/harmony/chord.ts`, `src/analysis/non-chord-tone.ts`, `src/harmony/progression-search.ts`, `tests/arrangement/guitar-shapes.test.ts`.

- [x] Test fretboard shape generation, physical constraints, cost components, bounds, determinism and JSON round trips.
- [x] Implement frozen standard tuning, bounded shape enumeration with pruning, playability validation and centralized chord intervals.
- [x] Implement beginner/standard/advanced profiles with documented hard limits and budgets.
- [x] Run focused tests.

### Task 2: Labels and sequence arrangement

**Files:** `src/arrangement/guitar-labels.ts`, `src/arrangement/guitar-arranger.ts`, `tests/arrangement/guitar-labels.test.ts`, `tests/arrangement/guitar-arranger.test.ts`.

- [x] Test German/international spelling, capo sounding identity, ranking, fixed capo, unsatisfiable diagnostics and negative inputs.
- [x] Implement deterministic label policy and bounded capo/shape beam search with decomposed scores.
- [x] Run focused tests.

### Task 3: Public API, fixtures, docs and delivery

**Files:** `src/index.ts`, `README.md`, `docs/architecture.md`, `docs/music-theory.md`, `docs/algorithm.md`, `docs/style-profiles.md`, `docs/roadmap.md`, `docs/testing.md`, `docs/adr/0006-guitar-voicing-and-capo.md`, original fixture and smoke scripts.

- [x] Test an original CC0 melody -> progression -> playable arrangement fixture with exact timing and serialized result.
- [x] Document public API, weights, limits and musical limitations.
- [x] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [x] Commit and push the focused M3 implementation.
