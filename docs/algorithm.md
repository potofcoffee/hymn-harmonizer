# Harmonization algorithm strategy

M2 implements the bounded search subset described here, M3 adds the guitar instrument-realization phase, M4 adds the SATB voice-leading phase, M5 adds the organ ergonomics phase, and M6 adds format adapters. M7+ adds modal analysis and profile-driven harmonic grammars. Joint ranking across targets beyond a single instrument and optional learned ranking remain design specifications; neither is required.

## Phase-separated search

1. Parse/normalize input without destroying spelling, rhythm, metadata or user constraints.
2. Analyze meter/accent, non-chord tones, phrase endpoints, tonal/mode candidates and potential harmonic change locations.
3. Generate permitted candidate harmonies at structural points using configurable chord vocabulary.
4. Evaluate functional plausibility, melodic fit, chord-change costs, cadences and pinned harmonies.
5. Perform bounded deterministic top-K search (consider beam search or dynamic programming for reduced states); retain diversity.
6. Realize each progression with a target arranger and validate target-specific hard constraints.
7. Rank joint harmony + arrangement results, exposing component scores, assumptions and rejected alternatives.

The implemented search supports major/minor candidates, caller key hints, phrase endings, default passing/neighbor-aware harmonic points, optional explicit points and hard pinned triads. It uses a deterministic beam capped at 64 states, analyzes at most 256 melody events and searches at most 24 key hypotheses. Defaults and scoring are specified in [ADR 0005](adr/0005-tonal-progression-search.md). Exhaustion due to a conflicting key/pin restriction returns an unsatisfiable result; there is no cancellation or partial-timeout status because the current hard bounds make each call finite.

Guitar realization enumerates at most 100000 fret patterns per voicing query, keeps the 256 cheapest shapes, and examines at most 16 shapes per chord in a beam of at most 32 states across at most 13 capo positions. Shape generation and capo/shape search are deterministic and cache voicing queries by written root pitch class and quality. The score is the sum of shape cost (average fret, span, distinct fretted frets, repeated-fret proxy, muted strings), transition cost (per-string fret movement plus a position-shift penalty), and a per-fret capo penalty. Hard playability limits come from the selected profile or explicit validated constraints; impossible chords produce structured diagnostics rather than relaxed shapes. Weights, limits and tie-breaks are specified in [ADR 0006](adr/0006-guitar-voicing-and-capo.md).

SATB generation enumerates chord tones within each voice's range (at most 16 pitches per voice), evaluates at most 8192 combinations per slice in a beam of at most 32 states over at most 64 chord onsets. Each slice is checked by a pure rule evaluator; hard-classified rules prune states while soft-classified rules contribute weighted components and inspectable findings. Candidate ranking uses total score, fewer findings and insertion order, then deduplicates spelled pitch signatures. The soprano and chord timings are fixed; the result is a set of bounded alternatives, not a proof of stylistic correctness. Rule classification, weights and limits are specified in [ADR 0007](adr/0007-satb-voice-leading.md).

Organ generation enumerates hand subsets and pedal tones inside profile ranges, capped at 16 pitches per hand and 8192 layouts per slice, searched in a beam of at most 32 states over at most 64 chord onsets. A pure evaluator prunes hard ergonomic violations (ranges, spans, hand ordering, chord-tone membership and pedal leaps where enabled) and scores soft preferences (pedal motion, root position, cadence, melody clarity, manual completeness and festive enrichment). Pedal suggestions are therefore chord tones by construction. Ranking and serialization follow the same deterministic tie-break and deduplication contract as M4. Ranges, weights and limits are specified in [ADR 0008](adr/0008-organ-ergonomics.md).

Styled modal generation ranks eight spelled scale families by raw note/phrase evidence, then searches mode-specific chord vocabularies with the same bounded beam as M2. The harmonic profile controls whether sevenths, secondary dominants, a raised minor leading tone, loop bias or cadence bonuses enter the vocabulary and score; hard pins and key hints are never relaxed. Output remains ordinary timed chords consumable by every arranger and adapter. See [ADR 0010](adr/0010-expanded-musical-languages.md).

## Hard constraints versus scores

Hard constraints include input integrity, pinned user choices, legal pitch/rhythm, strict enabled voice rules and physically realizable guitar shapes. Weighted preferences include smooth voice motion, simple chords, comfortable shape transitions, fewer chord changes and convincing cadences. Explicitly classify each rule in each profile. Never silently loosen hard constraints.

## Determinism

Use canonical event/voicing ordering and stable tie-breaks. Seed any stochastic heuristic explicitly and include version/seed in results. Avoid locale-dependent score ordering. Scoring terms should have defined scales and documented weights, rather than magic constants.

## Complexity

Cap melody length, branching factor, candidate count and beam width. Define cancellation and search-budget behavior. If a budget is exhausted, emit a partial-result status with diagnostics, not a false claim of exhaustive optimality. Report unsatisfiable constraints separately from timeout/unsupported style.

## Quality loops

Unit tests for each rule; property-based invariants; human-audited musical fixtures; progression regression tests; stress cases; and diagnostic consistency checks. Benchmark the impact of weights across different hymn styles instead of overfitting one tune. Evaluate candidate ranking separately from the absence of illegal results.
