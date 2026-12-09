# Test plan and acceptance criteria

See [QUALITY.md](../QUALITY.md) for mandatory command gates and coverage thresholds.

## Fixture approach

Use small hand-authored original phrases or properly licensed/public-domain melodies with documented **specific source edition and arrangement rights**. Fixtures must record provenance, license, expected invariant assertions and expected musical trade-offs. Avoid committing proprietary hymn texts or copied published organ settings.

The M0 fixture `tests/fixtures/original-phrase.json` is hand-authored original material with CC0 provenance metadata. M0 evaluates data invariants only; it does not claim musical quality or harmonization correctness.

The M1 fixture `tests/fixtures/m1-original-fragment.json` is also original CC0 test material. Its integration assertions cover exact melody preservation, supplied chord symbol preservation, local passing-tone classification, fit scoring, diagnostics, and deterministic repeatability. These checks do not constitute human musical review or a claim of artistic quality.

The M2 fixtures `tests/fixtures/m2-original-major.json` and `tests/fixtures/m2-original-minor.json` are original CC0 phrases with provenance metadata. Integration assertions check at least three alternatives per phrase, repeatability, preserved melody and total harmonic duration. These are automated invariant fixtures, not musician-reviewed golden harmonizations.

The M3 fixture `tests/fixtures/m3-original-guitar.json` is an original CC0 four-bar phrase with provenance metadata. Integration assertions check at least three ranked arrangements, preserved exact chord timing, played-shape/sounding-pitch-class identity under every capo, repeatability, JSON round trips, and a melody -> generated progression -> guitar arrangement path. It verifies invariants only; no musician has reviewed playability or musical quality.

The M4 fixture `tests/fixtures/m4-original-satb.json` is an original CC0 four-bar phrase with provenance metadata. Integration assertions check at least three ranked candidates, fixed soprano pitches, exact chord timing, chord-tone membership for all four voices, range and non-crossing constraints, absence of parallel perfect intervals, repeatability, JSON round trips, and a melody -> generated progression -> SATB arrangement path. It is an automated invariant fixture; no human musician review or golden-example evaluation has been performed.

The M5 fixture `tests/fixtures/m5-original-organ.json` is an original CC0 four-bar phrase with provenance metadata. Integration assertions check at least three ranked layouts, fixed melody and exact chord timing, melody-on-top of the right hand, chord-tone membership, hand spans and ordering, manual/pedal ranges, chord-tone pedal notes, repeatability, JSON round trips, and a melody -> generated progression -> organ arrangement path. It verifies ergonomic invariants only; no organist has played or reviewed the settings.

The M6 fixture `tests/fixtures/m6-original-score.json` is an original CC0 score with provenance metadata. Integration assertions check exact round trips through ChordPro, ABC, MusicXML and MIDI, idempotent re-export, and a melody -> generated progression -> export -> import -> guitar/SATB/organ arrangement path. It verifies format invariants only; no third-party validator or musician has reviewed the encoded files.

The M7+ fixture `tests/fixtures/m7-original-modal.json` is an original CC0 D-Dorian phrase with provenance metadata. Integration assertions check modal key recognition, that generated modal chords stay inside the spelled mode, success under all five harmonic profiles, repeatability, JSON round trips, and a modal phrase -> generated progression -> guitar/baroque-SATB/organ/ABC path. It documents automated profile compatibility only; no musician has reviewed the modal or historical style results.

## Required automated tests

1. **Theory primitives:** enharmonic identity versus spelling, transposition, interval direction, key/mode, accidentals, rational time, rests and pickup measures.
2. **Input:** malformed and overlapping events, impossible durations, invalid key/meter, contradictory fixed chords.
3. **Harmony:** passing notes do not force spurious changes; cadence recognition; stable candidate ordering; pinned chords honored; M2 fixture alternatives retain melody and duration.
4. **Guitar:** actual playable string/fret assignments; tuning, capo pitch identity, chord-shape difficulty, transitions and beginner simplification. M3 tests assert all sounded pitch classes belong to the requested chord, that every shape includes the root, that fret/span/finger/string hard bounds hold, that `(writtenRoot + capo) % 12 === soundingRoot`, and that impossible or fixed-capo cases return structured diagnostics.
5. **SATB:** melody preservation, voice ranges/ordering, parallels, tendency-tone handling, chord completeness and diagnostics. M4 tests evaluate each rule in isolation, verify profile severity (hard/soft/disabled), assert that hard violations are pruned, check that decomposed score components sum to the total, and confirm that impossible ranges produce structured unsatisfiable diagnostics.
6. **Organ:** pedal/manual limits, hand-span and melodic clarity. M5 tests evaluate each organ rule in isolation, assert that manualiter emits no pedal, that pedals sound chord tones, that spans/order/ranges are enforced as hard constraints, and that impossible ranges produce structured unsatisfiable diagnostics.
7. **Determinism:** same input and policy -> identical ordered results; seed recorded when relevant.
8. **Exports:** JSON round-trip; independent structural validation for implemented music formats. M6 tests assert exact document round trips for all four adapters, safe XML subset parsing (DTD/entity rejection), bounded MIDI event parsing, and actionable errors for unrepresentable durations and malformed input.
9. **Performance:** bounded worst-case behavior, graceful cancellation/exhaustion, memory constraints.
10. **Portability:** ESM imports, browser bundle smoke test and enforced 128 KiB minified / 48 KiB gzip budgets for the full ESM entry point. ESM smoke checks all four adapter round trips from the emitted package.

## Golden musical review

For each profile, maintain a small curated set of acceptable solutions, intentionally bad counterexamples and plain-English evaluation notes by a musician. Use relative/rule-based assertions where several musical answers are plausible; avoid snapshotting one arrangement as if it were the sole correct solution.

## Milestone exit requirements

- Every shipped public capability has automatic positive and negative tests.
- All mandatory QUALITY.md scripts pass with coverage gates met.
- At least one real end-to-end fixture demonstrates the milestone's capability.
- Diagnostic output explains invalid/unsatisfiable cases.
- README/API examples are executable or clearly marked illustrative.
- Human assessment is recorded for new musical styles, without claiming objective perfection.
