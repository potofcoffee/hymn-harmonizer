# Research notes and evaluation questions

This is a research shortlist, **not an endorsement or evidence that these projects have been tested**.

## Reference systems

- **DeepBach** — https://github.com/Ghadjeres/DeepBach — probabilistic generation of Bach-style chorales; useful for studying conditional multi-voice generation. Different scope and operational footprint from a deterministic browser library.
- **music21** — https://github.com/cuthbertLab/music21 — established Python computational musicology toolkit; useful for offline analysis, validation and prototyping rather than necessarily a runtime dependency.
- **Verovio** — https://github.com/rism-digital/verovio — music engraving library; possible downstream renderer, not part of this package's harmonic core.
- **Tonal** — https://github.com/tonaljs/tonal — TypeScript/JavaScript music theory utilities; evaluate spelling support, modularity, typings, licensing and exact duration needs before adoption.
- **OpenSheetMusicDisplay** — https://github.com/opensheetmusicdisplay/opensheetmusicdisplay — potential downstream presentation tool, not a core dependency.
- **ChordPro format** — https://www.chordpro.org/ — candidate lead-sheet interchange standard.
- **MusicXML** — https://www.musicxml.com/ — notation exchange format; adapters must preserve note spelling and timing.

## Research work before adopting dependencies

- Verify active maintenance, API coverage, package sizes and licenses against LGPL-3.0-or-later distribution.
- Test explicit enharmonic pitch spelling, modes and reversible transposition.
- Investigate deterministic bounded beam search, dynamic programming and constraint programming for harmony/voice leading; benchmark against hand-created fixtures.
- Evaluate practical guitar shape sets, capo sequence optimization and tuning representation.
- Evaluate organ-specific ergonomic rules and real congregational tempo phrasing.
- Compile a licensing-safe, stylistically diverse evaluation set; document edition-specific provenance.
- Distinguish music-notation accuracy from musical quality and playable execution.

## Legal note

Old melodies and historical scores are not automatically permission to copy a particular modern edition, arrangement, lyrics translation or corpus. Keep original hand-authored examples or clearly compatible licensed material; verify provenance for each imported example.
