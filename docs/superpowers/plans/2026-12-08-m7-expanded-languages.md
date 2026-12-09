# M7+ Expanded Musical Languages Implementation Plan

> **For agentic workers:** Required sub-skill: use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add additive modal/historical analysis and profile-driven harmonic grammars without changing M0–M6 APIs, plus documented, automated compatibility fixtures for each new style.

**Architecture:** `src/analysis/modal-analysis.ts` ranks spelled modal key candidates; `src/profiles/harmonic-profiles.ts` holds immutable grammar policies; `src/harmony/styled-progression-search.ts` runs a bounded deterministic beam over modal chord vocabularies. A new `baroque` SATB profile extends the existing profile record additively. No adapter, guitar or organ behavior changes.

**Tech Stack:** Existing strict TypeScript ESM package, Vitest, core pitch/time primitives, M4 chord spelling.

**Spec:** `docs/roadmap.md` M7+; decisions in `docs/adr/0010-expanded-musical-languages.md`.

## Global Constraints

- All new exports are additive; M0–M6 outputs keep their exact defaults and contracts.
- Modes are spelled from the tonic with correct letters/accidentals; no pitch-class-only shortcuts.
- Key/mode evidence is raw and inspectable, never presented as probability or certainty.
- Search remains bounded and deterministic with decomposed scores and unsatisfiable diagnostics.
- Fixtures are original CC0 invariant checks; no human review or learned/cloud ranking is claimed.

## Review Focus

- Modal scale spelling in flat and sharp keys, including phrygian/locrian and harmonic minor.
- Modal profiles do not apply harmonic-minor dominant alteration; romantic profile adds sevenths and secondary dominants explicitly.
- Pop/worship loop preference and baroque cadence emphasis are documented weights, not hidden rules.
- Output chords are valid `TimedChord` values consumable by all existing arrangers and adapters.

---

### Task 1: Modal analysis and harmonic profiles

**Files:** `src/analysis/modal-analysis.ts`, `src/profiles/harmonic-profiles.ts`, tests.

- [x] Test modal scale spelling, evidence ranking, hints and bounds; profile immutability and limits.
- [x] Implement modal key candidates and immutable harmonic style profiles.
- [x] Run focused tests.

### Task 2: Styled progression search

**Files:** `src/harmony/styled-progression-search.ts`, tests.

- [x] Test modal triads, sevenths, secondary dominants, loop/cadence weights, pins, bounds, unsatisfiable diagnostics, determinism and serialization.
- [x] Implement bounded deterministic search with score components.
- [x] Run focused tests.

### Task 3: Fixtures, docs and delivery

**Files:** `src/index.ts`, `src/profiles/satb-profiles.ts`, `README.md`, docs, fixtures, smoke scripts.

- [x] Test profile-specific original fixtures through analysis -> progression -> arrangement -> adapter paths with documented compatibility.
- [x] Document profiles, weights, limits, migration and limitations; no learned ranking dependency.
- [x] Run `npm ci`, `npm run check`, `npm audit --audit-level=low`, and `git diff --check`.
- [x] Commit and push the focused M7+ implementation.
