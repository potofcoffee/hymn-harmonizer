# Harmonization algorithm strategy

**Design specification only.**

## Phase-separated search

1. Parse/normalize input without destroying spelling, rhythm, metadata or user constraints.
2. Analyze meter/accent, non-chord tones, phrase endpoints, tonal/mode candidates and potential harmonic change locations.
3. Generate permitted candidate harmonies at structural points using configurable chord vocabulary.
4. Evaluate functional plausibility, melodic fit, chord-change costs, cadences and pinned harmonies.
5. Perform bounded deterministic top-K search (consider beam search or dynamic programming for reduced states); retain diversity.
6. Realize each progression with a target arranger and validate target-specific hard constraints.
7. Rank joint harmony + arrangement results, exposing component scores, assumptions and rejected alternatives.

## Hard constraints versus scores

Hard constraints include input integrity, pinned user choices, legal pitch/rhythm, strict enabled voice rules and physically realizable guitar shapes. Weighted preferences include smooth voice motion, simple chords, comfortable shape transitions, fewer chord changes and convincing cadences. Explicitly classify each rule in each profile. Never silently loosen hard constraints.

## Determinism

Use canonical event/voicing ordering and stable tie-breaks. Seed any stochastic heuristic explicitly and include version/seed in results. Avoid locale-dependent score ordering. Scoring terms should have defined scales and documented weights, rather than magic constants.

## Complexity

Cap melody length, branching factor, candidate count and beam width. Define cancellation and search-budget behavior. If a budget is exhausted, emit a partial-result status with diagnostics, not a false claim of exhaustive optimality. Report unsatisfiable constraints separately from timeout/unsupported style.

## Quality loops

Unit tests for each rule; property-based invariants; human-audited musical fixtures; progression regression tests; stress cases; and diagnostic consistency checks. Benchmark the impact of weights across different hymn styles instead of overfitting one tune. Evaluate candidate ranking separately from the absence of illegal results.
