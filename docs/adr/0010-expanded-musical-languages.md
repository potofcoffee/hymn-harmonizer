# ADR 0010: M7+ modal and expanded harmonic languages

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

M0–M6 covered major/minor tonal analysis, triads and instrument realization. M7+ requires modal and historical melodies, richer tonal grammar, modern pop/worship profiles and advanced arrangement profiles without changing established contracts or introducing a required network/learned service. Human-reviewed golden fixtures are not available, so compatibility must be documented precisely rather than asserted.

## Decision

All new exports are additive. `analyzeModalCandidates(input)` validates a melody and ranks eight spelled scale families: ionian, dorian, phrygian, lydian, mixolydian, aeolian, locrian and harmonic minor. Scales are spelled from a `SpelledPitch` tonic with diatonic letters and correct accidentals. Evidence is raw and inspectable: in-scale notes, out-of-scale notes, tonic phrase endings and mode-characteristic tones; it is not a probability or confidence. A `keyHint` is a hard restriction to one tonic/mode. Inputs are bounded to 256 melody events and 64 phrase endings.

`HARMONIC_PROFILES` contains five immutable grammar policies: `diatonic` (M2-compatible major/minor triads with a raised minor leading tone), `modal` (mode diatonic triads with no leading-tone alteration and a modal finalis bonus), `romantic` (diatonic sevenths, secondary dominants and cadence emphasis), `pop-worship` (triads with an I–V–vi–IV loop preference) and `baroque` (modal-finalis awareness with strong dominant-to-tonic cadences). Preferences are documented numeric weights in `HARMONIC_WEIGHTS`; no vocabulary is silently enriched.

`generateStyledProgressions(input)` runs a deterministic bounded beam over these vocabularies. Bounds match M2: 256 melody events, 64 harmonic change points, 64 pins, beam width 64, 24 key hypotheses and 20 returned candidates; defaults are 32, 6 and 5. Pinned chords and key hints are hard restrictions; contradictions return `status: 'unsatisfiable'` with structured diagnostics. Ties use total score, key evidence, fewer changes, spelled progression signature and mode order. Chord timings are derived from exact note onsets, and all chords are ordinary `TimedChord` values consumable by existing guitar, SATB, organ and adapter APIs.

A new immutable `baroque` SATB profile adds leading-tone resolution as a hard rule; it is an additive entry in `SATB_PROFILES`. Existing profile names, defaults and outputs are unchanged. No learned ranking, cloud service, telemetry or network dependency is introduced or planned as required.

## Alternatives

- **Extend M2's major/minor search directly:** would change established default outputs and cannot represent modal scales without a new vocabulary. Separate additive APIs preserve semver.
- **One universal style profile:** cannot express modal finalis, secondary dominants and loop preferences simultaneously without hidden behavior. Explicit immutable profiles are selected.
- **Learned or cloud ranking:** may be researched later but must never be mandatory. All current ranking is deterministic and inspectable.
- **Reimplement SATB/guitar/organ for each style:** unnecessary; generated harmony is already consumed by the existing arrangers.
- **Claim reviewed golden fixtures:** no musician has reviewed M7+ material. Fixtures are original CC0 invariant checks with explicit documented compatibility.

## Consequences

The grammar remains diatonic per mode, with sevenths and a limited set of secondary dominants only in the romantic profile. Modes are 12-TET spellings, not historical temperament or chant theory; no ornamentation, inversion-specific rules, phrase-aware dissonance, meter/accent analysis or modal counterpoint is modeled. Modal evidence counts note events and is not certainty. Baroque SATB can be unsatisfiable where `traditional` succeeds, and hard rules are never downgraded silently. All new APIs are additive in `0.1.x`; changing a mode list, profile weight or vocabulary is a breaking change requiring a version bump and migration note. Fixture compatibility statements in `docs/testing.md` are automated only; human review remains outstanding.
