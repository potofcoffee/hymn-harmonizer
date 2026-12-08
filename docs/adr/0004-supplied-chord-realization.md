# ADR 0004: Supplied-chord guitar-symbol realization

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

M1 needs a useful arrangement path without generating chords or claiming a chord symbol is playable. It must preserve caller timing and spelling, validate chord coverage, identify basic non-chord tones, and return a reproducible explanation of the supplied progression.

## Decision

The public entry point is `realizeGuitarSymbols(input: unknown): GuitarSymbolRealization`. Its input has an ordered monophonic melody of note/rest events and an ordered sequence of timed chords. Each chord root is a `SpelledPitch`; supported qualities are major, minor, diminished, augmented, sus2, sus4, major-seventh, dominant-seventh, minor-seventh, diminished-seventh, and half-diminished-seventh. Chord symbols use ASCII spellings (`C`, `Am`, `Bdim`, `Csus4`, `G7`, `Fmaj7`). Every supplied chord is a hard, pinned user choice and is preserved in output order with its exact timing.

Input must have 1–4096 dense melody events and 1–4096 dense chords. Event durations must be positive; onsets must be nonnegative and ordered; melody events may have gaps but may not overlap; chord events may have gaps but may not overlap. Every sounding note onset must fall inside exactly one chord segment. A chord need not cover a rest. Invalid structure, sparse arrays, unsupported quality, overlap, missing chord coverage, or unsafe rational arithmetic throws `ValidationError` with a field path. Chord/melody pitch disagreement is reported through tone classification and scoring rather than silently changing the requested chords or rejecting ornamentation.

Each sounding note is classified against the chord active at its onset as `chord-tone`, `passing-tone`, `neighbor-tone`, or `other`. Chord tones are checked first. A passing tone lies strictly between its immediately adjacent, non-rest pitches in one direction, with each semitone step at most two. A neighbor tone returns to the preceding exact sounding pitch, with a middle step at most two semitones. All other non-chord notes remain `other`; no claims are made about suspensions or stylistic function. Rests interrupt these local patterns.

`fitScore` is a deterministic note-count-weighted score from 0 to 100. Chord tones count 1.0, passing and neighbor tones count 0.75, and other tones count 0.0; divide by sounding-note count and multiply by 100. The result also exposes counts by classification and `other` tone diagnostics with event/chord indices. There is no candidate ranking in M1. Output retains copied readonly melody events and returns the timed chord-symbol arrangement, so no rhythmic or pitch transformation is implicit.

## Alternatives

- **Parse free-form chord strings:** easier to type, but adds ambiguous spelling, quality grammar, and parser errors before M1 needs them. Structured root/quality input is selected.
- **Reject every non-chord tone:** would reject common passing/neighbor notes and contradict melody preservation. Classify them and expose a score/diagnostic instead.
- **Duration-weight the score:** gives sustained notes larger influence, but introduces extra rational arithmetic and a policy choice without an evaluation corpus. M1 uses transparent event counts; a later scoring revision requires reviewed fixtures and an ADR.
- **Return playable guitar fingering:** chord labels alone cannot prove physical playability. Fret/string shapes and capo optimization remain M3.

## Consequences

The API is a deterministic supplied-input realization baseline, not a harmonizer or playability evaluator. Chord compatibility is local to note onsets; sustained notes crossing a chord boundary are not re-attacked or split. The score is a coarse fit signal, not confidence or a claim of artistic quality. Extensions, inversions, explicit pinned flags, slash bass, ties, phrase-aware classification, transposition, and automatic chord choice are deferred.
