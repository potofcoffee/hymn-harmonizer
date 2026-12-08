# ADR 0005: M2 tonal analysis and progression search

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

M2 adds automatic major/minor triad progressions while retaining M1's exact-time, spelled-pitch, pinned-chord, and deterministic-output contracts. Key ambiguity and phrase endings must be represented explicitly. Search must be bounded and explain why one candidate ranks above another or why hard constraints cannot be met.

## Decision

The public APIs are:

- `analyzeKeyCandidates(input)` validates the melody and returns ordered major/minor key candidates with in/out-of-scale note counts, tonic phrase-ending counts, and a raw evidence score. With no hint, it evaluates 12 canonical pitch-class tonic spellings in both modes. Candidate ranking is evidence only; it is not confidence.
- `generateProgressions(input)` searches those key candidates and returns a discriminated `success` or `unsatisfiable` result. A `keyHint` is a hard restriction to one spelled tonic and mode. Chord candidates are diatonic triads; in minor, the dominant triad is major and the leading-tone triad diminished (harmonic-minor functional palette).

Melody onsets form the candidate harmonic positions. By default, local passing and neighbor notes are ineligible change points, while other sounding-note onsets are eligible. Explicit `harmonicChangePoints` replace that default and are the caller's opt-in to a different rhythm. `phraseEndings` default to the final sounding-note end and can be supplied for multiple phrases. `pinnedChords` are exact onset/root/quality constraints; duplicate contradictory pins are valid input that produces an unsatisfiable result rather than a relaxed progression.

Search uses deterministic beam search. Limits are 256 melody events, 64 harmonic change points, 64 pins, beam width 64, 24 key hypotheses, and 20 returned candidates. Defaults are beam width 32, six key hypotheses, and five candidates. Exceeding an input/options bound is a `ValidationError`; it is never silently truncated. A search that finds no progression satisfying the hard hints/pins returns `status: 'unsatisfiable'` with structured diagnostics.

The progression score components are centralized: chord tone `+2`, passing/neighbor note `+1`, other note `-2`, chord change `-1`, phrase-ending tonic `+1`, dominant-to-tonic phrase ending `+2`, and normalized key evidence multiplied by `0.25`. The total is their sum. Beam ties use degree-sequence order; final candidates sort by total score, key evidence, fewer changes, spelled progression signature, then canonical key order. Duplicate chord-symbol/timing progressions are removed while retaining the highest-ranked key explanation.

## Alternatives

- **Return only one inferred key:** hides close major/minor and enharmonic candidates. Ranked key evidence is returned and options bound how many keys enter progression search.
- **Exhaustively enumerate progressions:** grows exponentially with harmonic positions. Bounded beam search supplies deterministic top candidates within a documented budget.
- **Change harmony at every note:** overreacts to passing/neighbor notes. Default positions exclude locally detected ornaments; callers can explicitly supply another harmonic rhythm.
- **Treat key hints and pins as soft preferences:** can violate caller decisions without clear failure. They are hard restrictions; conflicting pins return structured unsatisfiable diagnostics.
- **Use an opaque single score:** prevents meaningful review. Components and all weights are exposed and documented.

## Consequences

M2 outputs candidate chord symbols through existing `TimedChord` values and does not realize guitar fingering. Harmonic rhythm is onset-based because M1 has no meter model; callers may provide explicit change points. Key evidence counts note events rather than duration. Passing/neighbor detection is local and does not identify suspensions, ties, phrase-aware ornaments, or historical/modal grammar. The score is a simple ranking policy, not a claim of artistic quality or globally optimal search.
