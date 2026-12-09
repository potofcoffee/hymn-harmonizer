# Format adapters

M6 adds dependency-free import/export for four formats. Adapters read and write a canonical `ScoreDocument` built from validated core melody/chord values; they never generate harmony or change arrangement results. See [ADR 0009](adr/0009-adapter-boundary.md) for the contract and alternatives.

## Canonical document

```ts
import {
  createExactTime,
  createSpelledPitch,
  exportChordPro,
  parseChordPro,
  validateScoreDocument,
} from '@potofcoffee/hymn-harmonizer';

const score = validateScoreDocument({
  title: 'Original phrase',
  key: {
    tonic: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
    mode: 'major',
  },
  meter: { numerator: 4, denominator: 4 },
  melody: [
    {
      kind: 'note',
      pitch: createSpelledPitch({ letter: 'C', accidental: 0, octave: 4 }),
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
  chords: [
    {
      root: createSpelledPitch({ letter: 'C', accidental: 0, octave: 3 }),
      quality: 'major',
      start: createExactTime(0, 1),
      duration: createExactTime(1, 1),
    },
  ],
});

const text = exportChordPro(score);
const roundTripped = parseChordPro(text); // deeply equal to score
```

Public functions: `validateScoreDocument`, `exportChordPro`/`parseChordPro`, `exportAbc`/`parseAbc`, `exportMusicXml`/`parseMusicXml`/`parseXml`, and `exportMidi`/`parseMidi`. Shared helpers (`ticksToExactTime`, `exactTimeToTicks`, key/label/pitch conversions) are exported for consumers that need to inspect the mappings.

All adapters use **480 ticks per quarter**. A duration such as `1/3` of a quarter is not representable and throws `ValidationError`; `1/4` is 120 ticks and round-trips. Documents are bounded to 256 melody events, 64 chords and a 256-character title.

## Format mappings and limitations

| Format   | Preserved                                                                                 | Limitation                                                                                                         |
| -------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ChordPro | title, key, meter, exact note/rest timing, spelled pitches, chord roots/qualities/octaves | Uses namespaced `hh:` directives for timing; plain ChordPro consumers see a chord chart with pitch names as lyrics |
| ABC      | same fields, plus accidentals and octaves 2–6                                             | `%%HH chord` annotations carry exact chord timing; quoted chord labels are informational only                      |
| MusicXML | same fields, key fifths/mode, time signature, harmony offsets and chord kinds             | Single part/measure subset; `<root-octave>` is an extension; chord durations derive from consecutive offsets       |
| MIDI     | same fields via note events, meta events and `HH:` text annotations                       | Enharmonic spelling is canonicalized from note numbers; fixed velocity; no controllers                             |

Parser hardening: MusicXML rejects DTDs, entity declarations, unknown entities, unquoted attributes, mismatched tags and files above 512 KiB/20000 nodes/32 nesting levels. MIDI rejects running status, unsupported status bytes, unclosed notes and files above 1 MiB/20000 events. Text adapters reject files above 256 KiB/8192 lines.

The fixture `tests/fixtures/m6-original-score.json` verifies that all four formats round-trip an original CC0 score and that imported harmony can be realized by the guitar, SATB and organ arrangers. It does not claim musician or external-tool review.

## Browser budget and versioning

The ESM entry point is tree-shakeable (`sideEffects: false`) and uses only Web-standard byte APIs. `npm run build` bundles it for the browser and enforces **128 KiB minified / 48 KiB gzip**; exceeding either budget fails the build.

Adapter exports are additive in `0.1.x`. The serialized grammar (the `HH:` directives, `%%HH chord` lines and `<root-octave>` element) and the 480-tick grid are public contracts. Changing any of them, or a format mapping, requires a version bump and re-exporting existing documents. Deprecated directives will be accepted for at least one minor version before removal, with a migration note in this file and an ADR. No network service is required or used.
