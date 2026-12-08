# M5 Organ Arrangements Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add ergonomic organ realization with manualiter and manual/pedal layouts, profile-dependent hard/soft rules, bounded deterministic ranking and explainable diagnostics, without touching guitar, SATB, progression search or adapters.

**Architecture:** Put immutable profiles in `src/profiles/organ-profiles.ts`, pure slice evaluation in `src/arrangement/organ-rules.ts`, and validation plus bounded search in `src/arrangement/organ.ts`. Reuse core spelled pitch/exact time, chord tone spelling from M4 and the validator pattern from M1–M4. Keep organ fingering/pedal rules separate from SATB rule policy.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, M0 core primitives, M1 validators, M4 chord-spelling helper.

**Spec:** `docs/roadmap.md` M5; decisions in `docs/adr/0008-organ-ergonomics.md`.

## Global Constraints

- Soprano melody and exact chord timing are fixed; no harmony or rhythm is rewritten.
- Vertical slices occur at chord onsets; a sounding soprano note is required there.
- Pedal, when present, sounds only chord tones and respects range and movement limits; manualiter never emits a pedal.
- Hand spans and ranges are real ergonomic hard limits and are never silently widened.
- Bounded candidate sets/beam/candidates with deterministic tie-breaks and decomposed scores.
- Fixture documents known limitations; no human musician review is claimed.

## Review Focus

- Hand span and hand-ordering violations are pruned, not softened.
- Pedal notes are chord tones and pedal movement stays within configured bounds.
- Congregational keeps the melody alone in the right hand; festive may add chord tones.
- Manualiter produces `pedal: null` everywhere.
- Results are deterministic, serializable and preserve exact input timing.

---

### Task 1: Profiles and rule evaluation

**Files:** `src/profiles/organ-profiles.ts`, `src/arrangement/organ-rules.ts`, `tests/arrangement/organ-rules.test.ts`.

- [x] Test range, hand span, hand order, pedal chord tone/leap, stepwise/root/cadence bonuses, melody clarity and profile severity.
- [x] Implement immutable profiles and a pure slice evaluator with centralized weights.
- [x] Run focused tests.

### Task 2: Bounded arrangement search

**Files:** `src/arrangement/organ.ts`, `tests/arrangement/organ.test.ts`.

- [x] Test candidate generation, profile behavior, exact timing, fixed melody, unsatisfiable diagnostics, bounds, negative inputs, determinism and JSON round trips.
- [x] Implement input validation, bounded hand/pedal candidate generation and deterministic beam search.
- [x] Run focused tests.

### Task 3: Public API, fixture, docs and delivery

**Files:** `src/index.ts`, `README.md`, `docs/architecture.md`, `docs/music-theory.md`, `docs/algorithm.md`, `docs/style-profiles.md`, `docs/roadmap.md`, `docs/testing.md`, `docs/adr/0008-organ-ergonomics.md`, original fixture, smoke scripts.

- [x] Test an original CC0 melody -> progression -> organ arrangement fixture with exact timing and serialized results.
- [x] Document API, profiles, weights, limits and known limitations.
- [x] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [x] Commit and push the focused M5 implementation.
