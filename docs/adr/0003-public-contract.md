# ADR 0003: Initial package and error contract

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The repository starts with design documents and needs an importable library foundation without advertising future harmonization behavior.

## Decision

Publish an ESM-first package named `@potofcoffee/hymn-harmonizer` with a single root export and generated declarations. Core constructors validate unknown external values and throw `ValidationError`, which exposes stable code `INVALID_INPUT`, a message, and a JSONPath-like `path`. The core uses no runtime dependencies. Public functions are exported from `src/index.ts`; internal analysis, harmony, arrangement, profile, and adapter directories are added only when those milestones need them.

## Alternatives

- **Premature full directory scaffolding:** creates empty boundaries that can drift before their responsibilities exist.
- **Error result unions for every constructor:** avoids exceptions but adds ceremony to simple value construction; structured exceptions are selected for invalid calls in this foundation.
- **CommonJS or dual module output:** adds packaging complexity without an identified consumer requirement; ESM is the stated library direction.

## Consequences

Consumers can import stable root exports in Node ESM and browser bundlers. There is no harmonization API in M0. A future validation-heavy batch API may choose discriminated result unions while retaining `ValidationError` for invalid primitive construction.
