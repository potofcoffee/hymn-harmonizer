import { describe, expect, it } from 'vitest';
import {
  exportMusicXml,
  parseMusicXml,
  parseXml,
} from '../../src/adapters/musicxml.js';

const time = (numerator: number, denominator = 1) => ({
  numerator,
  denominator,
});

const score = () => ({
  title: 'XML & <original>',
  key: {
    tonic: { letter: 'E', accidental: -1, octave: 4 },
    mode: 'minor' as const,
  },
  meter: { numerator: 4, denominator: 4 },
  melody: [
    {
      kind: 'note' as const,
      pitch: { letter: 'E', accidental: -1, octave: 4 },
      start: time(0),
      duration: time(1),
    },
    {
      kind: 'rest' as const,
      start: time(1),
      duration: time(1, 2),
    },
    {
      kind: 'note' as const,
      pitch: { letter: 'G', accidental: 1, octave: 5 },
      start: time(3, 2),
      duration: time(5, 2),
    },
  ],
  chords: [
    {
      root: { letter: 'E', accidental: -1, octave: 3 },
      quality: 'minor' as const,
      start: time(0),
      duration: time(1),
    },
    {
      root: { letter: 'D', accidental: 0, octave: 2 },
      quality: 'dominant-seventh' as const,
      start: time(1),
      duration: time(3),
    },
  ],
});

describe('MusicXML adapter', () => {
  it('round-trips exact times, spelling, harmony and escaped titles', () => {
    const input = score();
    const xml = exportMusicXml(input);
    expect(xml).toContain('XML &amp; &lt;original&gt;');
    expect(xml).toContain('<divisions>480</divisions>');
    expect(parseMusicXml(xml)).toEqual(input);
    expect(parseMusicXml(exportMusicXml(parseMusicXml(xml)))).toEqual(input);
  });

  it('parses the restricted XML subset safely', () => {
    const tree = parseXml(
      '<?xml version="1.0"?><!-- ok --><a x="1"><b>hi</b></a>',
    );
    expect(tree[0]?.name).toBe('a');
    expect(tree[0]?.attributes.x).toBe('1');
    expect(tree[0]?.children[0]?.text).toBe('hi');
    expect(() =>
      parseXml('<!DOCTYPE note [<!ENTITY x "y">]><a/>'),
    ).toThrowError('DTD and entity declarations are not allowed');
    expect(() => parseXml('<a>&custom;</a>')).toThrowError(
      'Unsupported XML entity',
    );
    expect(() => parseXml('<a><b></a>')).toThrowError(
      'Mismatched XML closing tag',
    );
    expect(() => parseXml('<a x=1/>')).toThrowError('Unquoted XML attribute');
    expect(() => parseXml('<a/>'.repeat(20_001))).toThrowError(
      'XML element budget exceeded',
    );
    expect(() => parseXml('x'.repeat(513 * 1024))).toThrowError(
      'exceeds 512 KiB',
    );
    expect(() => parseXml(7)).toThrowError('XML input must be a string');
  });

  it('rejects unsupported MusicXML constructs and bad divisions', () => {
    const base = exportMusicXml(score());
    expect(() =>
      parseMusicXml(base.replaceAll('score-partwise', 'score-timewise')),
    ).toThrowError('Expected score-partwise root');
    expect(() =>
      parseMusicXml(base.replace('<kind>min</kind>', '<kind>weird</kind>')),
    ).toThrowError('Unsupported MusicXML chord kind');
    expect(() =>
      parseMusicXml(base.replace('<note><pitch>', '<note><chord/><pitch>')),
    ).toThrowError('Chord notes are not supported');
    expect(() =>
      parseMusicXml(
        base.replace('<divisions>480</divisions>', '<divisions>7</divisions>'),
      ),
    ).toThrowError('divisions must map to the 480-tick grid');
    expect(() =>
      parseMusicXml(
        base.replace('<duration>480</duration>', '<duration>nope</duration>'),
      ),
    ).toThrowError('Invalid note duration');
  });

  it('returns actionable validation failures for bad export documents', () => {
    expect(() =>
      exportMusicXml({
        ...score(),
        melody: [
          {
            kind: 'note',
            pitch: { letter: 'C', accidental: 0, octave: 4 },
            start: time(0),
            duration: time(1, 7),
          },
        ],
      }),
    ).toThrowError('not representable');
  });
});
