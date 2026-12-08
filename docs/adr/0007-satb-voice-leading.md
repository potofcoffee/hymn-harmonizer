# ADR 0007: M4 SATB voice leading

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

M4 adds four-part harmonization while preserving M0–M3 contracts. Voice-leading rules are contextual: a rule that is fatal in a strict chorale style may be merely undesirable for a beginner exercise. Results must expose which voice pair and slice triggered a rule, why a candidate ranked where it did, and why no candidate exists when hard rules conflict. No human musician review has been performed, so the ADR must not imply stylistic validation.

## Decision

The public entry point is `harmonizeSATB(input: unknown): SatbResult`. Input requires a validated melody and timed chord sequence; `profile` defaults to `traditional`, and optional `keyHint` and bounded `options` are supported. The soprano is fixed. Vertical slices occur at chord onsets, and a sounding soprano note must start at each chord onset; missing or resting onsets throw `ValidationError`. Chord onsets, durations, spellings and the soprano are never changed. Soprano notes between chord onsets are treated as ornamentation and are not re-voiced.

`spellChordTone(root, interval)` spells each chord tone by diatonic letter steps plus an accidental in the range −2…+2, preserving enharmonic spelling (a third above F-sharp is A-sharp). Unsupported intervals and spellings requiring triple accidentals (for example a B-sharp augmented fifth) are rejected. Voice candidates are chord tones across a bounded five-octave window, filtered by the profile's sounding range and deduplicated by pitch height.

Rules are classified per profile as `hard`, `soft` or `disabled`:

| Rule                    | simple   | traditional | strict |
| ----------------------- | -------- | ----------- | ------ |
| range / crossing        | hard     | hard        | hard   |
| overlap                 | soft     | soft        | hard   |
| spacing                 | disabled | soft        | hard   |
| parallel perfect        | soft     | hard        | hard   |
| direct perfect          | disabled | soft        | hard   |
| doubled leading tone    | soft     | hard        | hard   |
| chord completeness      | soft     | soft        | hard   |
| large leap              | soft     | soft        | soft   |
| leading-tone resolution | disabled | soft        | soft   |

Hard violations are pruned during a deterministic beam search; soft findings are retained as inspectable violations with rule code, severity, slice index, voice pair and a plain-English message. `range`, `crossing`, `overlap`, `spacing`, `parallel-perfect`, `direct-perfect`, `doubled-leading-tone`, `chord-completeness`, `large-leap` and `leading-tone-resolution` are the classified rule codes. Root doubling, soprano chord membership, bass root position and cadence observations carry documented soft weights but are not classified as style rules. All numeric weights are centralized in `SATB_WEIGHTS`; score components are `chordToneFit`, `doubling`, `spacing`, `voiceMotion`, `counterpoint` and `cadence`, whose sum is the reported total.

The key center comes from `keyHint` or, if absent, the first chord root; the leading tone is one semitone below it. This is a documented approximation for progressions that begin away from the tonic. Search bounds are 64 slices, beam width 1–32, candidates 1–10, pitch candidates per voice 1–16 and combinations per slice 1–8192; profile defaults are (12, 3), (16, 5) and (24, 8) for beam/candidates. Exceeding a bound throws `ValidationError` rather than truncating. If every voicing is blocked, the result is `status: 'unsatisfiable'` with structured diagnostics naming the rule, slice and chord. Results are frozen, deterministic and serializable; ties use fewer findings, then insertion order, and duplicate pitch signatures are removed.

## Alternatives

- **One fixed rule set for all styles:** simpler but cannot express beginner versus strict policies without silently changing behavior.
- **Exhaustive global optimization:** would consider exponentially many four-part paths; a bounded beam gives deterministic top candidates within a stated budget.
- **Treat hard rules as scoring penalties:** would emit forbidden parallels or crossings as if acceptable. Hard rules are pruned and reported separately.
- **Accept arbitrary chord-string input:** ambiguous enharmonic spelling would break the spelled-pitch invariant; structured roots and qualities are retained.
- **Claim reviewed musical quality:** no human review exists for M4 fixtures. The fixture verifies invariants only.

## Consequences

M4 emits playable pitch assignments, not engraved parts: no stems, ties, lyrics, or voice-specific articulations. It does not model meter/accent, suspensions, prepared dissonance, inversion-specific doubling rules, or style-specific melodic grammars; the leading-tone rule applies whenever a voice leaves the key's leading tone, not only at true cadences. Range limits are sounding-pitch bounds, not singer metadata. A strict profile can be unsatisfiable for melodies that a simple profile accepts, and callers should supply `keyHint` when the first chord is not the tonic. The fixture is automated invariant material with CC0 provenance; human review and counterexamples remain required before any performance or publication use. The SATB result is not assumed ergonomic for organ (M5).
