# Music theory rules

This document defines candidate rules and test cases, not one universally valid historical theory.

## Analysis before harmony

Analyze accent, meter, phrase boundaries, cadence destinations, mode/key and harmonic rhythm. Passing tones, neighbors, suspensions, anticipations and ornamental notes need not be chord members or trigger chord changes. Support manually supplied phrase markers and pinned chord symbols when inference is ambiguous.

## Tonal progression generation

Start with major and minor, diatonic triads, simple predominant–dominant–tonic grammar and cadence-aware scoring. Expand to sevenths, secondary dominants, chromatic harmony and richer jazz/pop vocabularies only as profile requirements justify. Differentiate hard melody incompatibility from tolerable non-chord tones.

M2 currently provides major/minor evidence ranking (not probabilistic certainty), a caller-supplied hard key hint, simple phrase-ending evidence, and bounded diatonic triad alternatives. Passing and neighbor onsets are excluded from the default harmonic change points. Phrase endings can receive tonic and V-to-I bonuses. Minor uses a raised leading tone to allow a major dominant and leading-tone diminished triad. Exact heuristic weights and limitations are in [ADR 0005](adr/0005-tonal-progression-search.md); the implementation does not yet model suspensions, meter/accent, inversions, or context-sensitive dissonance resolution.

## SATB

For traditional four-part textures, evaluate S/A/T/B ranges, spacing, crossing/overlap, parallel and direct perfect fifths/octaves, singable leaps, tendency tones, dissonance preparation/resolution, doubling, chord completeness and cadence behavior. All are **contextual** and configurable as hard/soft/disabled by style. Preserve soprano melody unless transformation is explicit.

## Organ

Evaluate manualiter/pedaliter modes, keyboard and pedal ranges, hand spans, clarity of melody, voice placement, pedal movement and sensible phrasing. Do not assume a playable SATB vocal score is automatically ergonomic on an organ.

## Guitar

Separate abstract chord symbols from realizable string/fret shapes. Assess open shapes, barre demands, voicing range, fret span, finger count, transitions, tuning, alternate tuning (later), and capo. Capo recommendations must preserve sounding key; output can show shapes and sounding chords. Beginners should have fewer changes and simpler shapes, and may deliberately omit extensions where permitted.

## Historical and modern styles

Modal chorales and chant should not be forced into functional major/minor cadences. Modern worship, pop and folk accompaniments may use simpler looping progressions and different rhythmic/harmonic constraints. Provide documented profiles, not one fixed "correct" harmonic vocabulary.

## Verification

Record which events and voice pairs caused each rule violation and why. Retain multiple valid musical solutions. Human-reviewed golden examples and counterexamples should document stylistic reasons, not merely a pass/fail score.
