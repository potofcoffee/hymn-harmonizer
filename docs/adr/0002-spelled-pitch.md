# ADR 0002: Spelled pitch model

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Written enharmonic spelling carries musical meaning and must not be collapsed into pitch class. The initial core needs one portable, deterministic representation before keys, intervals, or transposition are introduced.

## Decision

Represent a pitch by letter `A`–`G`, accidental semitones `-2` through `2`, and a safe-integer written octave. This models double flats through double sharps in 12-tone equal temperament. `samePitchClass` compares chromatic classes but leaves both input values unchanged. `pitchToString` uses ASCII `b` and `#` symbols.

## Alternatives

- **MIDI integer only:** discards written spelling and octave naming policy.
- **Arbitrary accidental magnitude:** permits theoretical spellings but expands validation and display policy before a consumer needs it.
- **Library dependency:** could supply broader theory operations but would make a future dependency choice part of the earliest public API.

## Consequences

Enharmonic values remain distinct. This is not a complete temperament, key-signature, interval, or transposition model. German B/H naming is a display policy for a future layer, not a change to chromatic pitch.
