# Instrument and style profiles

Profiles should be typed, versioned and serializable where possible. Each profile specifies harmonic vocabulary, harmonic-rhythm preferences, dissonance handling, cadential grammar, hard constraints and weighted preferences.

## Guitar profiles (implemented in M3)

| Profile  | maxFret | maxSpan | maxCapo | Absolute fret ceiling | Shapes/chord | Beam | Candidates |
| -------- | ------- | ------- | ------- | --------------------- | ------------ | ---- | ---------- |
| simple   | 7       | 3       | 7       | 19                    | 6            | 16   | 5          |
| standard | 12      | 4       | 12      | 24                    | 8            | 16   | 5          |
| advanced | 12      | 6       | 12      | 24                    | 10           | 24   | 8          |

All profiles require at least three played strings and at most four distinct fretted frets. They share the cost weights in `GUITAR_WEIGHTS`; differences are hard physical limits and search budgets, never silent rule relaxations. Callers may override shape constraints and option bounds explicitly; bad bounds are rejected. Profiles do not rewrite supplied harmonic rhythm.

## SATB profiles (implemented in M4)

| Profile     | Beam | Candidates | Overlap | Spacing | Parallels | Direct perfects | Doubled leading tone | Incomplete chord |
| ----------- | ---- | ---------- | ------- | ------- | --------- | --------------- | -------------------- | ---------------- |
| simple      | 12   | 3          | soft    | off     | soft      | off             | soft                 | soft             |
| traditional | 16   | 5          | soft    | soft    | hard      | soft            | hard                 | soft             |
| strict      | 24   | 8          | hard    | hard    | hard      | hard            | hard                 | hard             |
| baroque     | 24   | 8          | hard    | hard    | hard      | hard            | hard                 | hard             |

Range and crossing are hard in all four profiles; large leaps are soft, leading-tone resolution is disabled in `simple`, soft in `traditional`/`strict` and hard in the new `baroque` profile. These are rule policies, not claims of historical authenticity. An explicit `keyHint` is recommended when the progression does not begin on the tonic. The baroque profile can be unsatisfiable where `traditional` succeeds.

## Harmonic grammar profiles (implemented in M7+)

| Profile     | Vocabulary                              | Leading tone    | Style preference                 |
| ----------- | --------------------------------------- | --------------- | -------------------------------- |
| diatonic    | triads                                  | raised in minor | M2-compatible default            |
| modal       | mode diatonic triads                    | unaltered       | modal finalis bonus              |
| romantic    | triads + sevenths + secondary dominants | raised in minor | cadence emphasis                 |
| pop-worship | triads                                  | unaltered       | I–V–vi–IV loop bonus             |
| baroque     | triads                                  | raised in minor | strong dominant-to-tonic cadence |

All five are immutable policies in `HARMONIC_PROFILES`; weights are centralized in `HARMONIC_WEIGHTS`. No profile silently changes another profile's vocabulary or weights.

## Organ profiles (implemented in M5)

| Profile        | Pedal | Right-hand chord tones | Left-hand tones | Pedal tones | Right span | Left span | Beam | Candidates |
| -------------- | ----- | ---------------------- | --------------- | ----------- | ---------- | --------- | ---- | ---------- |
| congregational | yes   | 0                      | 2               | root/fifth  | 12         | 12        | 16   | 5          |
| manualiter     | no    | 0–1                    | 2               | none        | 12         | 10        | 16   | 5          |
| festive        | yes   | 0–2                    | 3               | all tones   | 14         | 14        | 24   | 8          |

Hand ranges and spans, hand ordering, melody position and chord-tone membership are hard in every profile. The pedal leap limit is hard in `congregational`, disabled with the pedal in `manualiter`, and soft in `festive`. Festive also rewards extra right-hand chord tones; other profiles reward stepwise pedal motion and root position. These are ergonomic limits, not claims about a particular instrument or player.

## Later profiles

Baroque chorale, Romantic organ, modal/historical chant, contemporary worship, pop/folk. These require explicit theory policies and tests; names are not promises of stylistic authenticity.

## Configuration

Profiles should support target range/tuning, allowed chord types, permitted changes per measure, strict/soft rule classification, costs for leaps/barres/fret shifts, capo range, voice ranges, and output spelling (including German B/H).

Never convert a forbidden harmonic event into a permitted one by silently downgrading a user-selected strict rule. Make defaults and overrides explicit in result metadata.

## Guitar capo semantics

Distinguish sounding chord (e.g. E-flat major) and played shape (C major with capo at fret 3). M3 implements this: for capo `c`, shapes are generated for written root pitch class `(soundingRoot - c + 12) % 12`, and the result carries both `shapeLabel` and `soundingLabel`. Optimize the set of chord shapes and their transitions jointly, not each chord independently. A capo is penalized per fret, so it is suggested when it materially reduces shape/transition cost, not universally. German B/H is only an output spelling policy: B means B-flat and H means B natural, with no pitch-class change.
