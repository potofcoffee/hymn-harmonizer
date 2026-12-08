# Instrument and style profiles

Profiles should be typed, versioned and serializable where possible. Each profile specifies harmonic vocabulary, harmonic-rhythm preferences, dissonance handling, cadential grammar, hard constraints and weighted preferences.

## Initial candidate profiles

| Target | Profile        | Priorities                                                                            |
| ------ | -------------- | ------------------------------------------------------------------------------------- |
| Guitar | simple         | Familiar open-position shapes, limited changes, manageable transitions, optional capo |
| Guitar | standard       | More inversions and sevenths when musically useful, playable shapes                   |
| Guitar | advanced       | Extended chords, richer harmonic rhythm, more complex shapes                          |
| SATB   | traditional    | Singable four-part homophony, careful voice leading                                   |
| Organ  | congregational | Clear melody, mostly steady chordal rhythm, easy manual/pedal realization             |
| Organ  | manualiter     | No pedal, bounded hand span and playable keyboard voicings                            |
| Organ  | festive        | Richer cadential/color options while preserving congregational support                |

## Later profiles

Baroque chorale, Romantic organ, modal/historical chant, contemporary worship, pop/folk. These require explicit theory policies and tests; names are not promises of stylistic authenticity.

## Configuration

Profiles should support target range/tuning, allowed chord types, permitted changes per measure, strict/soft rule classification, costs for leaps/barres/fret shifts, capo range, voice ranges, and output spelling (including German B/H).

Never convert a forbidden harmonic event into a permitted one by silently downgrading a user-selected strict rule. Make defaults and overrides explicit in result metadata.

## Guitar capo semantics

Distinguish sounding chord (e.g. E-flat major) and played shape (C major with capo at fret 3). Optimize the set of chord shapes and their transitions jointly, not each chord independently. A capo may reduce barre difficulty but is not universally optimal; rank alternatives based on profile and instrument configuration.
