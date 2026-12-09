# Music theory rules

This document defines candidate rules and test cases, not one universally valid historical theory.

## Analysis before harmony

Analyze accent, meter, phrase boundaries, cadence destinations, mode/key and harmonic rhythm. Passing tones, neighbors, suspensions, anticipations and ornamental notes need not be chord members or trigger chord changes. Support manually supplied phrase markers and pinned chord symbols when inference is ambiguous.

## Tonal progression generation

Start with major and minor, diatonic triads, simple predominant–dominant–tonic grammar and cadence-aware scoring. Expand to sevenths, secondary dominants, chromatic harmony and richer jazz/pop vocabularies only as profile requirements justify. Differentiate hard melody incompatibility from tolerable non-chord tones.

M2 currently provides major/minor evidence ranking (not probabilistic certainty), a caller-supplied hard key hint, simple phrase-ending evidence, and bounded diatonic triad alternatives. Passing and neighbor onsets are excluded from the default harmonic change points. Phrase endings can receive tonic and V-to-I bonuses. Minor uses a raised leading tone to allow a major dominant and leading-tone diminished triad. Exact heuristic weights and limitations are in [ADR 0005](adr/0005-tonal-progression-search.md); the implementation does not yet model suspensions, meter/accent, inversions, or context-sensitive dissonance resolution.

## Modal and expanded styles

M7+ spells eight scale families from a written tonic: the seven church modes plus harmonic minor. Evidence counts in-scale notes, out-of-scale notes, tonic phrase endings and mode-characteristic degrees; it is raw evidence, not certainty. The `modal` harmonic profile uses each mode's diatonic triads without raising the minor leading tone and rewards a finalis on the tonic. `diatonic` keeps the M2 major/minor behavior, `romantic` adds diatonic sevenths and a limited set of secondary dominants, `pop-worship` prefers an I–V–vi–IV loop, and `baroque` rewards dominant-to-tonic cadences. All are bounded deterministic ranking policies. The styles are 12-TET diatonic approximations: no historical temperament, chant grammar, ornamentation, inversion-specific doubling or meter/accent analysis is modeled. See [ADR 0010](adr/0010-expanded-musical-languages.md).

## SATB

For traditional four-part textures, evaluate S/A/T/B ranges, spacing, crossing/overlap, parallel and direct perfect fifths/octaves, singable leaps, tendency tones, dissonance preparation/resolution, doubling, chord completeness and cadence behavior. All are **contextual** and configurable as hard/soft/disabled by style. Preserve soprano melody unless transformation is explicit.

M4 implements range, crossing, overlap, spacing, parallel/direct perfect intervals, doubled leading tones, chord completeness, large leaps and leading-tone resolution with `simple`, `traditional` and `strict` classifications; root doubling, soprano chord membership, bass root position and cadence are separate soft weights. Vertical slices occur at chord onsets and require a sounding soprano note there; notes between onsets are not re-harmonized. Hard violations are pruned with structured diagnostics, while soft violations are returned with voice pair and slice. The key center comes from an explicit hint or the first chord root, and the leading tone is one semitone below it. M4 does not model meter/accent, suspensions, prepared dissonance, inversions or style-specific melodic grammars; the leading-tone rule is a simple approximation, not a cadence analysis. See [ADR 0007](adr/0007-satb-voice-leading.md).

## Organ

Evaluate manualiter/pedaliter modes, keyboard and pedal ranges, hand spans, clarity of melody, voice placement, pedal movement and sensible phrasing. Do not assume a playable SATB vocal score is automatically ergonomic on an organ.

M5 implements three organ profiles. `manualiter` emits no pedal and bounds the left-hand span; `congregational` keeps the melody alone on top of the right hand and uses only root/fifth pedal tones; `festive` allows more right-hand chord tones, all chord tones in the pedal and wider spans, rewarded by a documented enrichment weight. Hand ranges and spans, hand ordering, chord-tone membership and pedal leap limits are hard; stepwise pedal motion, root position, final tonic pedal, melody clarity and left-hand comfort are soft. Pedal notes are always chord tones, so a suggestion never contradicts the supplied harmony. The model does not cover registration, actual fingerings, toe-heel technique, ties or phrase-aware pedaling, and no organist has reviewed the fixture. See [ADR 0008](adr/0008-organ-ergonomics.md).

## Guitar

Separate abstract chord symbols from realizable string/fret shapes. M3 generates shapes from standard tuning (E2 A2 D3 G3 B3 E4, low to high) and checks fret range, span, one-finger-per-distinct-fret feasibility, minimum played strings, and membership in the chord's tone set. A shared fret is treated as a possible barre and contributes to a documented soft cost, not a verified fingering. Capo recommendations are chosen jointly with shapes because transitions matter; capo `c` turns a written root pitch class `w` into sounding pitch class `(w + c) % 12`, so the sounding key is preserved by construction. Output distinguishes the written shape label from the caller's spelled sounding chord. `simple`, `standard` and `advanced` profiles bound fret range, span, capo range and shape budgets; they never silently downgrade a hard constraint. Harmonic rhythm stays exactly as supplied, and only contiguous identical chords may be merged. Alternate tunings, slash bass, inversions, strumming patterns and true barre fingerings remain future work.

## Historical and modern styles

Modal chorales and chant should not be forced into functional major/minor cadences. Modern worship, pop and folk accompaniments may use simpler looping progressions and different rhythmic/harmonic constraints. Provide documented profiles, not one fixed "correct" harmonic vocabulary.

## Verification

Record which events and voice pairs caused each rule violation and why. Retain multiple valid musical solutions. Human-reviewed golden examples and counterexamples should document stylistic reasons, not merely a pass/fail score.
