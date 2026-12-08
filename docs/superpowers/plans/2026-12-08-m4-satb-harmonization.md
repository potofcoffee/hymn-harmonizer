# M4 SATB Harmonization Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add bounded, deterministic four-part harmonization with a fixed soprano, profile-classified hard/soft voice-leading rules, explainable violations and ranked candidates, without touching guitar realization, progression search or adapters.

**Architecture:** Put chord-tone spelling in `src/harmony/chord-spelling.ts`, rule severities/ranges/weights in `src/profiles/satb-profiles.ts`, pure rule evaluation in `src/arrangement/satb-rules.ts`, and input validation plus bounded search in `src/arrangement/satb.ts`. Keep all exact-time and spelled-pitch behavior in core. M0–M3 APIs remain intact.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, M0 exact rational time and spelled pitch, M1 melody/chord validators, M3 profile pattern.

**Spec:** `docs/roadmap.md` M4; decisions in `docs/adr/0007-satb-voice-leading.md`.

## Global Constraints

- Soprano melody and exact chord timing are fixed; no harmony or rhythm is rewritten.
- Vertical slices occur at chord onsets; a sounding soprano note is required at each onset.
- Hard rule violations are pruned, never silently downgraded; impossible inputs return structured unsatisfiable diagnostics.
- Soft rules contribute documented, separately inspectable weights; violations report voice pair and slice index.
- Bounded pitch candidates, combinations, beam width and candidate count; stable deterministic tie-breaks.
- No claim of human musician review; fixtures verify invariants only.

## Review Focus

- Correct enharmonic spelling of chord tones in sharp and flat keys.
- Parallel and direct perfect intervals, crossing, overlap, spacing and doubled leading tones are detected and classified per profile.
- Soprano notes, spellings and exact timings survive serialization and repeated calls.
- Impossible ranges produce diagnostics instead of silently widened ranges.

---

### Task 1: Chord spelling and profile rule policies

**Files:** `src/harmony/chord-spelling.ts`, `src/profiles/satb-profiles.ts`, `tests/harmony/chord-spelling.test.ts`.

- [x] Test enharmonic chord-tone spelling in C, F#, Bb and minor/diminished/seventh qualities; invalid intervals and bounds.
- [x] Implement diatonic-letter spelling with accidental resolution and immutable profiles with rule severities and ranges.
- [x] Run focused tests.

### Task 2: Rule evaluation and bounded search

**Files:** `src/arrangement/satb-rules.ts`, `src/arrangement/satb.ts`, `tests/arrangement/satb-rules.test.ts`, `tests/arrangement/satb.test.ts`.

- [x] Test each rule in isolation, hard pruning, soft scores, deterministic ranking, unsatisfiable diagnostics, input bounds and missing soprano coverage.
- [x] Implement pure rule checks and deterministic bounded beam search with decomposed scores.
- [x] Run focused tests.

### Task 3: Public API, fixture, docs and delivery

**Files:** `src/index.ts`, `README.md`, `docs/architecture.md`, `docs/music-theory.md`, `docs/algorithm.md`, `docs/style-profiles.md`, `docs/roadmap.md`, `docs/testing.md`, `docs/adr/0007-satb-voice-leading.md`, original fixture, smoke scripts.

- [x] Test an original CC0 melody -> progression -> SATB arrangement fixture with exact timing and serialized results.
- [x] Document API, rule classification, weights, limits and musical limitations (including absent human review).
- [x] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [x] Commit and push the focused M4 implementation.
