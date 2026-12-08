# ADR 0008: M5 organ ergonomics and layouts

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

M5 adds organ realization without assuming that a singable SATB score or a playable guitar chart is ergonomic at a console. A layout must fit each hand, keep the melody audible, place the pedal on sounding harmony, and respect movement limits. Manualiter has no pedal at all, while congregational and festive styles use pedal differently. Results must be deterministic, explainable and bounded, and must not claim human review that has not happened.

## Decision

The public entry point is `arrangeOrgan(input: unknown): OrganResult`. Input requires a validated melody and timed chord sequence; `profile` defaults to `congregational`, and optional `keyHint` and bounded `options` are supported. The soprano is fixed. Vertical slices occur at chord onsets, where a sounding melody note is required; missing onsets throw `ValidationError`. Chord onsets, durations, pitch spelling and the melody are never changed.

Three immutable profiles are provided. `congregational` keeps the melody alone in the right hand, uses two left-hand chord tones, and restricts the pedal to root or fifth within C2–G3. `manualiter` has no pedal at all, permits one chord tone beneath the melody, and tightens the left-hand span to ten semitones. `festive` permits two right-hand chord tones, three left-hand tones, all chord tones in the pedal, and wider spans; it rewards right-hand enrichment and treats large pedal leaps as a soft preference rather than a hard block.

Rules are classified as `hard`, `soft` or `disabled` per profile. Hard rules are range, melody-fixed (melody present and highest in the right hand), hand span, hand ordering, chord-tone membership for manuals and pedal, and — where the pedal is enabled — the pedal leap limit. Soft rules are pedal stepwise motion, pedal root position, final tonic pedal, melody clarity, manual completeness, left-hand comfort and festive right-hand enrichment. Violations carry rule code, severity, slice index, voice and a message. Centralized `ORGAN_WEIGHTS` produce components `harmonySupport`, `ergonomics`, `pedalMotion`, `melodicClarity` and `cadence`, whose sum is the reported total.

Pedal pitches are generated from chord tones only, so a suggested pedal always sounds the current harmony; root and fifth are preferred unless the festive profile allows all tones. Hand candidates are generated within explicit ranges, deduplicated by pitch height and limited per hand; hand ordering and span are checked against the same limits used during generation. Search bounds are 64 slices, beam width 1–32, candidates 1–10, pitch candidates per hand 1–16 and layouts per slice 1–8192; defaults are (16, 5) for congregational/manualiter and (24, 8) for festive. Exceeding a bound throws `ValidationError`. If no layout satisfies the hard rules, the result is `status: 'unsatisfiable'` with diagnostics naming the rule, slice and chord. Results are frozen, deterministic and serializable; ties use fewer findings, then insertion order, and duplicate pitch signatures are removed.

## Alternatives

- **Reuse SATB voicings directly:** would ignore hand spans and pedal reach; a singable four-part score is not automatically ergonomic on an organ.
- **Allow non-chord pedal tones:** would make the accompaniment contradict the supplied harmony without telling the caller.
- **One fixed profile:** cannot express manualiter versus congregational versus festive priorities without silently changing rules.
- **Widen ranges when a chord is unreachable:** hides an actionable ergonomic conflict. Impossible layouts return structured diagnostics instead.
- **Emit notation or registration data:** engraving and stop selection belong to later adapters and are not part of this ergonomic model.

## Consequences

M5 produces pitch assignments, not organ notation: no stems, beam groups, articulation, registration, toe-heel indications or combination stops. It does not model actual fingerings, physical hand size beyond span limits, sustain/pedal technique, meter/accent, phrasing, ties or suspensions. Chord changes follow the supplied timings exactly. The original CC0 fixture is an automated invariant check, not a musician-reviewed or played-through setting; human evaluation remains outstanding. Organ layouts are not derived from M4 SATB results and make no claims about vocal singability.
