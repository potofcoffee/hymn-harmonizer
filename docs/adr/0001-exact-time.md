# ADR 0001: Exact-time representation

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Musical positions and durations must remain exact through arithmetic and serialization. Floating point fractions such as `1/3` cannot preserve this invariant. M0 needs a small stable primitive without introducing a runtime dependency.

## Decision

Represent `ExactTime` as an immutable pair of safe-integer `numerator` and positive safe-integer `denominator`. Constructors reduce by the greatest common divisor; zero normalizes to `0/1`. Arithmetic that exceeds JavaScript's safe integer range returns a structured `ValidationError`. Comparisons use `BigInt` cross-products, and the canonical string form is an integer or `numerator/denominator` parsed by `exactTimeFromString`.

## Alternatives

- **Floating point:** compact, but loses exactness for common tuplets and sums.
- **BigInt numerator/denominator:** supports larger arithmetic but is not directly JSON serializable and is less convenient for consumers.
- **String-backed rational:** serializable but moves validation and arithmetic costs into every operation.

## Consequences

The representation is JSON-friendly and exact within safe integer bounds. Callers needing values beyond those bounds need a future, explicitly versioned wider representation. Denominators are positive; negative time values are currently allowed for general arithmetic and do not imply that musical durations may be negative.
