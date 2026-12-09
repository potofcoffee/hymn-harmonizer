import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrangeGuitar } from '../../src/arrangement/guitar-arranger.js';
import { arrangeOrgan } from '../../src/arrangement/organ.js';
import { harmonizeSATB } from '../../src/arrangement/satb.js';
import { validateRecord } from '../../src/core/validation.js';
import { generateProgressions } from '../../src/harmony/progression-search.js';
import { exportAbc, parseAbc } from '../../src/adapters/abc.js';
import { exportChordPro, parseChordPro } from '../../src/adapters/chordpro.js';
import { exportMidi, parseMidi } from '../../src/adapters/midi.js';
import { exportMusicXml, parseMusicXml } from '../../src/adapters/musicxml.js';
import {
  validateScoreDocument,
  type ScoreDocument,
} from '../../src/adapters/document.js';

function loadFixture(): {
  readonly provenance: unknown;
  readonly document: ScoreDocument;
} {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL('../fixtures/m6-original-score.json', import.meta.url),
      'utf8',
    ),
  );
  const fixture = validateRecord(raw, ['provenance', 'input']);
  return {
    provenance: fixture.provenance,
    document: validateScoreDocument(fixture.input),
  };
}

const ADAPTERS = [
  { name: 'ChordPro', export: exportChordPro, parse: parseChordPro },
  { name: 'ABC', export: exportAbc, parse: parseAbc },
  { name: 'MusicXML', export: exportMusicXml, parse: parseMusicXml },
  { name: 'MIDI', export: exportMidi, parse: parseMidi },
] as const;

describe('M6 adapter round trips', () => {
  it('records original CC0 provenance for the score fixture', () => {
    const provenance = validateRecord(loadFixture().provenance, [
      'title',
      'creator',
      'license',
      'modifications',
      'evaluation',
    ]);
    expect(provenance.license).toBe('CC0-1.0');
  });

  it('round-trips the original score through every adapter', () => {
    const { document } = loadFixture();
    for (const adapter of ADAPTERS) {
      const encoded = adapter.export(document);
      const decoded = adapter.parse(encoded);
      expect(decoded, adapter.name).toEqual(document);
      expect(adapter.parse(adapter.export(decoded)), adapter.name).toEqual(
        document,
      );
    }
  });

  it('round-trips a generated progression and feeds every arrangement core', () => {
    const { document } = loadFixture();
    const generated = generateProgressions({
      melody: document.melody,
      keyHint: {
        tonic: document.key?.tonic,
        mode: document.key?.mode ?? 'major',
      },
    });
    expect(generated.status).toBe('success');
    const progression = generated.candidates[0];
    expect(progression).toBeDefined();
    if (progression === undefined) {
      return;
    }
    const generatedDocument = validateScoreDocument({
      title: document.title,
      key: document.key,
      meter: document.meter,
      melody: document.melody,
      chords: progression.chords,
    });
    for (const adapter of ADAPTERS) {
      const decoded = adapter.parse(adapter.export(generatedDocument));
      expect(decoded.chords, adapter.name).toEqual(progression.chords);
      expect(decoded.melody, adapter.name).toEqual(document.melody);
      expect(
        arrangeGuitar({ melody: decoded.melody, chords: decoded.chords })
          .status,
      ).toBe('success');
      expect(
        harmonizeSATB({ melody: decoded.melody, chords: decoded.chords })
          .status,
      ).toBe('success');
      expect(
        arrangeOrgan({ melody: decoded.melody, chords: decoded.chords }).status,
      ).toBe('success');
    }
  });
});
