# ADR 0009: M6 adapter boundary and format contracts

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

M6 adds interoperability without pulling parsers, DOM libraries or network code into the deterministic core. Each target format loses different information: chord symbols have no rhythm in plain ChordPro, MIDI has no chord symbols or rest events, and MusicXML supports many constructs the library does not model. The adapter contract must make those losses explicit, reject malformed input defensively, and stay small enough for browser bundles. No new runtime dependency is acceptable.

## Decision

All adapters share a validated `ScoreDocument`: a title, optional key/meter hints, exact timed melody events, and exact timed chords. Limits are 256 melody events, 64 chord events and a 256-character title; exceeding them throws `ValidationError`. Durations must be an integral number of ticks on a shared **480-ticks-per-quarter** grid; unrepresentable rational durations are rejected rather than rounded.

Exports and parsers are paired for four formats:

- **ChordPro:** `{title}`, `{key}` plus namespaced `{hh:meter}`, `{hh:note:start:duration}` and `{hh:chord:start:duration:octave}` directives, bracketed chord symbols and ASCII pitch tokens (`-` for rests). Standard ChordPro consumers can ignore the `hh:` extension directives and still see a readable chord/lyric chart.
- **ABC:** `X/T/M/L/K` headers, `%%HH chord <start> <duration> <label> <octave>` annotations, ABC accidentals/octave marks/fractional durations, and informational quoted chord labels. The parser treats `L` as a note value (`L:1/4` is one quarter). ABC octave support is 2–6.
- **MusicXML:** one part, measures with `divisions` 480, key fifths/mode, time signature, `<harmony>` with offset/root/kind plus a namespaced `<root-octave>` element, and notes/rests with exact durations. The restricted XML parser rejects `DOCTYPE`, `ENTITY`, unknown entities, unquoted attributes, mismatched tags, more than 20000 nodes, 32 levels of nesting and inputs above 512 KiB.
- **MIDI:** single-track SMF format 0 at 480 ticks per quarter. Melody uses note-on/note-off pairs with fixed velocity; title, tempo, key and time signature use meta events; chords and rests use namespaced text meta events (`HH:<start>:<duration>:<octave>:<label>` and `HH:rest:<start>:<duration>`). MIDI note numbers are mapped back with a canonical international spelling, so enharmonic spelling is intentionally not preserved.

Parsers reject running status, unsupported status bytes, unclosed or unmatched notes, invalid variable-length quantities, malformed annotations and inputs above 1 MiB or 20000 events. All outputs and parsed documents are frozen and deterministic. Every format round-trips the canonical document within its documented subset; the M6 fixture asserts this across all four and feeds the imported harmony into guitar, SATB and organ arrangements.

Browser portability uses only `TextEncoder`/`TextDecoder`, typed arrays and `DataView`-style byte reads, with no Node-only APIs in `src/`. The smoke build enforces budgets of 128 KiB minified and 48 KiB gzip for the complete ESM entry point. Public adapter exports are additive in `0.1.x`; the format grammar (including `HH:` directives and `<root-octave>`) is part of the contract. Renaming or removing a directive, changing the tick grid or altering a format mapping is a breaking change requiring a minor version bump and re-export of existing documents. ADRs and `docs/adapters.md` record migration notes.

## Alternatives

- **Use third-party XML/MIDI libraries:** nicer generality, but larger bundles, extra supply-chain surface and transitive network-capable code; rejected for a dependency-free core package.
- **Round durations to the nearest tick:** would silently change exact timing, violating the core invariant. Rejection with an actionable error is selected.
- **Accept arbitrary MusicXML:** full DTD/entity support reintroduces XXE-style risk. A narrow, entity-safe subset is parsed and anything else is rejected.
- **Omit chord metadata from MIDI:** simpler, but would make MIDI round trips lossy beyond pitch spelling. Namespaced text events preserve the supplied harmony for library round trips while remaining ignorable by other tools.
- **Make adapters mutate arrangement results:** would blur the boundary between serialization and harmony/voicing. Adapters only read and write the canonical score.

## Consequences

The formats are supported subsets, not full implementations: no ties, tuplets, lyrics, dynamics, staff layout, barlines, pickup-specific semantics or MIDI controllers beyond tempo/time/key. Chord durations in MusicXML are derived from consecutive harmony offsets; a chord annotation without a following offset inherits the remaining melody duration. ABC octave range and MIDI canonical spelling are explicit limitations. Our parser validates its own structural subset; no third-party validator is invoked, so external interoperability must be checked by consumers with their own tools. Human review of format output has not been performed.
