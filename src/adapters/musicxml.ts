import { ValidationError } from '../core/errors.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import type { ExactTime } from '../core/time.js';
import {
  ADAPTER_TICKS_PER_QUARTER,
  exactTimeToTicks,
  keyFromFifths,
  keyToFifths,
  ticksToExactTime,
  validateScoreDocument,
  type ScoreDocument,
} from './document.js';
import type { ChordQuality } from '../harmony/chord.js';

const MAX_XML_LENGTH = 512 * 1024;
const MAX_NODES = 20_000;
const MAX_DEPTH = 32;
const MAX_TEXT_LENGTH = 4096;

const KIND_TO_QUALITY: Readonly<Record<string, ChordQuality>> = Object.freeze({
  maj: 'major',
  min: 'minor',
  dim: 'diminished',
  aug: 'augmented',
  sus2: 'sus2',
  sus4: 'sus4',
  maj7: 'major-seventh',
  dom7: 'dominant-seventh',
  min7: 'minor-seventh',
  dim7: 'diminished-seventh',
  'half-dim7': 'half-diminished-seventh',
});

const QUALITY_TO_KIND: Readonly<Record<ChordQuality, string>> = Object.freeze({
  major: 'maj',
  minor: 'min',
  diminished: 'dim',
  augmented: 'aug',
  sus2: 'sus2',
  sus4: 'sus4',
  'major-seventh': 'maj7',
  'dominant-seventh': 'dom7',
  'minor-seventh': 'min7',
  'diminished-seventh': 'dim7',
  'half-diminished-seventh': 'half-dim7',
});

/** Minimal XML node tree produced by the restricted, entity-safe parser. */
export interface XmlNode {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly XmlNode[];
  readonly text: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeEntities(value: string): string {
  if (/&(?!#\d+;|amp;|lt;|gt;|quot;|apos;)/.test(value)) {
    throw new ValidationError('Unsupported XML entity', '$.xml');
  }
  return value.replace(
    /&(#\d+|amp|lt|gt|quot|apos);/g,
    (match, entity: string) => {
      if (entity.startsWith('#')) {
        const code = Number(entity.slice(1));
        if (!Number.isSafeInteger(code) || code < 0 || code > 0x10ffff) {
          throw new ValidationError('Invalid XML character entity', '$.xml');
        }
        return String.fromCodePoint(code);
      }
      const decoded: Readonly<Record<string, string>> = {
        amp: '&',
        lt: '<',
        gt: '>',
        quot: '"',
        apos: "'",
      };
      const replacement = decoded[entity];
      if (replacement === undefined) {
        throw new ValidationError('Unsupported XML entity', '$.xml');
      }
      return replacement;
    },
  );
}

/** Parse only the safe XML subset used by this adapter; reject DTDs and entities. */
export function parseXml(rawInput: unknown): readonly XmlNode[] {
  if (typeof rawInput !== 'string') {
    throw new ValidationError('XML input must be a string', '$');
  }
  if (rawInput.length > MAX_XML_LENGTH) {
    throw new ValidationError('XML input exceeds 512 KiB', '$');
  }
  const input: string = rawInput;
  if (/<!DOCTYPE|<!ENTITY/i.test(input)) {
    throw new ValidationError(
      'DTD and entity declarations are not allowed',
      '$.xml',
    );
  }
  let position = 0;
  let nodeCount = 0;
  const NAME_PATTERN = /[A-Za-z][\w:.-]*/y;

  function skipSpace(): void {
    while (position < input.length && /\s/.test(input[position] ?? '')) {
      position += 1;
    }
  }

  function parseName(): string {
    NAME_PATTERN.lastIndex = position;
    const match = NAME_PATTERN.exec(input);
    if (match === null) {
      throw new ValidationError('Invalid XML name', '$.xml');
    }
    position = NAME_PATTERN.lastIndex;
    return match[0];
  }

  function parseNode(depth: number): XmlNode | undefined {
    if (depth > MAX_DEPTH) {
      throw new ValidationError('XML nesting exceeds 32 levels', '$.xml');
    }
    skipSpace();
    if (position >= input.length || (input[position] ?? '') !== '<') {
      return undefined;
    }
    if (input.startsWith('<!--', position)) {
      const end = input.indexOf('-->', position + 4);
      if (end < 0) {
        throw new ValidationError('Unterminated XML comment', '$.xml');
      }
      position = end + 3;
      return parseNode(depth);
    }
    if (input.startsWith('<?', position)) {
      const end = input.indexOf('?>', position + 2);
      if (end < 0) {
        throw new ValidationError('Unterminated XML declaration', '$.xml');
      }
      position = end + 2;
      return parseNode(depth);
    }
    if (input.startsWith('</', position)) {
      return undefined;
    }
    if (input.startsWith('<!', position)) {
      throw new ValidationError('Unsupported XML declaration', '$.xml');
    }
    position += 1;
    const name = parseName();
    const attributes: Record<string, string> = {};
    while (true) {
      skipSpace();
      if (input.startsWith('/>', position)) {
        position += 2;
        nodeCount += 1;
        if (nodeCount > MAX_NODES) {
          throw new ValidationError('XML element budget exceeded', '$.xml');
        }
        return Object.freeze({
          name,
          attributes: Object.freeze(attributes),
          children: Object.freeze([]),
          text: '',
        });
      }
      if ((input[position] ?? '') === '>') {
        position += 1;
        break;
      }
      const attributeName = parseName();
      skipSpace();
      if ((input[position] ?? '') !== '=') {
        throw new ValidationError('Malformed XML attribute', '$.xml');
      }
      position += 1;
      skipSpace();
      const quote = input[position];
      if (quote !== '"' && quote !== "'") {
        throw new ValidationError('Unquoted XML attribute', '$.xml');
      }
      const end = input.indexOf(quote, position + 1);
      if (end < 0) {
        throw new ValidationError('Unterminated XML attribute', '$.xml');
      }
      const value = input.slice(position + 1, end);
      if (
        value.length > MAX_TEXT_LENGTH ||
        Object.keys(attributes).length >= 32
      ) {
        throw new ValidationError('XML attribute budget exceeded', '$.xml');
      }
      attributes[attributeName] = decodeEntities(value);
      position = end + 1;
    }

    const children: XmlNode[] = [];
    let text = '';
    while (position < input.length) {
      if (input.startsWith('</', position)) {
        position += 2;
        const closeName = parseName();
        skipSpace();
        if ((input[position] ?? '') !== '>') {
          throw new ValidationError('Malformed XML closing tag', '$.xml');
        }
        position += 1;
        if (closeName !== name) {
          throw new ValidationError('Mismatched XML closing tag', '$.xml');
        }
        nodeCount += 1;
        if (nodeCount > MAX_NODES) {
          throw new ValidationError('XML element budget exceeded', '$.xml');
        }
        return Object.freeze({
          name,
          attributes: Object.freeze(attributes),
          children: Object.freeze(children),
          text: decodeEntities(text),
        });
      }
      const child = parseNode(depth + 1);
      if (child !== undefined) {
        children.push(child);
      } else {
        const next = input.indexOf('<', position);
        if (next < 0) {
          throw new ValidationError('Unterminated XML element', '$.xml');
        }
        const chunk = input.slice(position, next);
        text += chunk;
        if (text.length > MAX_TEXT_LENGTH) {
          throw new ValidationError('XML text budget exceeded', '$.xml');
        }
        position = next;
      }
    }
    throw new ValidationError('Unterminated XML element', '$.xml');
  }

  const roots: XmlNode[] = [];
  while (position < input.length) {
    const node = parseNode(0);
    if (node !== undefined) {
      roots.push(node);
    } else {
      break;
    }
  }
  return Object.freeze(roots);
}

function findChild(node: XmlNode, name: string): XmlNode | undefined {
  return node.children.find((child) => child.name === name);
}

function childText(
  node: XmlNode | undefined,
  name: string,
): string | undefined {
  const child = node === undefined ? undefined : findChild(node, name);
  return child?.text.trim();
}

/** Export a canonical score as a single-part MusicXML document. */
export function exportMusicXml(input: unknown): string {
  const document = validateScoreDocument(input);
  const divisions = ADAPTER_TICKS_PER_QUARTER;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<score-partwise version="4.0">',
    `  <work><work-title>${escapeXml(document.title)}</work-title></work>`,
    '  <part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>',
    '  <part id="P1">',
    '    <measure number="1">',
    '      <attributes>',
    `        <divisions>${divisions}</divisions>`,
  ];
  if (document.key !== undefined) {
    lines.push(
      `        <key><fifths>${keyToFifths(document.key)}</fifths><mode>${
        document.key.mode
      }</mode></key>`,
    );
  }
  const meter = document.meter ?? { numerator: 4, denominator: 4 };
  lines.push(
    `        <time><beats>${meter.numerator}</beats><beat-type>${meter.denominator}</beat-type></time>`,
    '        <clef><sign>G</sign><line>2</line></clef>',
    '      </attributes>',
  );
  for (const chord of document.chords) {
    lines.push(
      `      <harmony><offset>${exactTimeToTicks(
        chord.start,
      )}</offset><root><root-step>${chord.root.letter}</root-step><root-alter>${
        chord.root.accidental
      }</root-alter><root-octave>${chord.root.octave}</root-octave></root><kind>${
        QUALITY_TO_KIND[chord.quality]
      }</kind></harmony>`,
    );
  }
  for (const event of document.melody) {
    if (event.kind === 'rest') {
      lines.push(
        `      <note><rest/><duration>${exactTimeToTicks(
          event.duration,
        )}</duration><voice>1</voice></note>`,
      );
    } else {
      lines.push(
        `      <note><pitch><step>${event.pitch.letter}</step><alter>${
          event.pitch.accidental
        }</alter><octave>${event.pitch.octave}</octave></pitch><duration>${exactTimeToTicks(
          event.duration,
        )}</duration><voice>1</voice></note>`,
      );
    }
  }
  lines.push('    </measure>', '  </part>', '</score-partwise>');
  return `${lines.join('\n')}\n`;
}

/** Parse the restricted MusicXML subset exported by this adapter. */
export function parseMusicXml(input: unknown): ScoreDocument {
  const roots = parseXml(input);
  const score = roots.find((node) => node.name === 'score-partwise');
  if (score === undefined) {
    throw new ValidationError('Expected score-partwise root', '$.xml');
  }
  const title = childText(findChild(score, 'work'), 'work-title') ?? '';
  const part = findChild(score, 'part');
  if (part === undefined) {
    throw new ValidationError('MusicXML part is missing', '$.xml.part');
  }
  let divisions = ADAPTER_TICKS_PER_QUARTER;
  let fifths: number | undefined;
  let mode: 'major' | 'minor' | undefined;
  let meter:
    { readonly numerator: number; readonly denominator: number } | undefined;
  const melody: {
    readonly kind: 'note' | 'rest';
    readonly pitch?: SpelledPitch;
    readonly start: ExactTime;
    readonly duration: ExactTime;
  }[] = [];
  const harmonies: {
    readonly start: ExactTime;
    readonly root: SpelledPitch;
    readonly quality: ChordQuality;
  }[] = [];

  let measureOffsetTicks = 0;
  for (const measure of part.children.filter(
    (child) => child.name === 'measure',
  )) {
    const attributes = findChild(measure, 'attributes');
    const divisionText = childText(attributes, 'divisions');
    if (divisionText !== undefined) {
      const value = Number(divisionText);
      if (!Number.isSafeInteger(value) || value < 1) {
        throw new ValidationError(
          'Invalid MusicXML divisions',
          '$.xml.divisions',
        );
      }
      divisions = value;
    }
    const keyNode =
      attributes === undefined ? undefined : findChild(attributes, 'key');
    const fifthsText = childText(keyNode, 'fifths');
    if (fifthsText !== undefined) {
      fifths = Number(fifthsText);
      if (!Number.isSafeInteger(fifths)) {
        throw new ValidationError('Invalid MusicXML key', '$.xml.key');
      }
    }
    const modeText = childText(keyNode, 'mode');
    if (modeText === 'major' || modeText === 'minor') {
      mode = modeText;
    }
    const timeNode =
      attributes === undefined ? undefined : findChild(attributes, 'time');
    const beatsText = childText(timeNode, 'beats');
    const beatTypeText = childText(timeNode, 'beat-type');
    if (beatsText !== undefined && beatTypeText !== undefined) {
      meter = {
        numerator: Number(beatsText),
        denominator: Number(beatTypeText),
      };
    }

    let measureCursor = measureOffsetTicks;
    for (const child of measure.children) {
      if (child.name === 'harmony') {
        const offsetText = childText(child, 'offset') ?? '0';
        const rootNode = findChild(child, 'root');
        const step = childText(rootNode, 'root-step');
        const alterText = childText(rootNode, 'root-alter') ?? '0';
        const octaveText = childText(rootNode, 'root-octave') ?? '4';
        const kind = childText(child, 'kind');
        if (step === undefined || kind === undefined) {
          throw new ValidationError(
            'Incomplete MusicXML harmony',
            '$.xml.harmony',
          );
        }
        const quality = KIND_TO_QUALITY[kind];
        if (quality === undefined) {
          throw new ValidationError(
            'Unsupported MusicXML chord kind',
            '$.xml.harmony',
          );
        }
        const offset = Number(offsetText);
        if (!Number.isSafeInteger(offset) || offset < 0) {
          throw new ValidationError(
            'Invalid MusicXML harmony offset',
            '$.xml.harmony',
          );
        }
        const alter = Number(alterText);
        const rootOctave = Number(octaveText);
        if (!Number.isSafeInteger(alter) || !Number.isSafeInteger(rootOctave)) {
          throw new ValidationError(
            'Invalid MusicXML root alter or octave',
            '$.xml.harmony',
          );
        }
        harmonies.push({
          start: scaleTicks(offset + measureOffsetTicks, divisions),
          root: createSpelledPitch({
            letter: step as PitchLetter,
            accidental: alter,
            octave: rootOctave,
          }),
          quality,
        });
        continue;
      }
      if (child.name !== 'note') {
        continue;
      }
      if (findChild(child, 'chord') !== undefined) {
        throw new ValidationError(
          'Chord notes are not supported',
          '$.xml.note',
        );
      }
      const durationText = childText(child, 'duration');
      if (durationText === undefined) {
        throw new ValidationError('Note duration is missing', '$.xml.note');
      }
      const durationTicks = Number(durationText);
      if (!Number.isSafeInteger(durationTicks) || durationTicks < 0) {
        throw new ValidationError('Invalid note duration', '$.xml.note');
      }
      const duration = scaleTicks(durationTicks, divisions);
      const rest = findChild(child, 'rest') !== undefined;
      const pitchNode = findChild(child, 'pitch');
      if (!rest && pitchNode === undefined) {
        throw new ValidationError('Note has no pitch or rest', '$.xml.note');
      }
      let pitch: SpelledPitch | undefined;
      if (pitchNode !== undefined) {
        const step = childText(pitchNode, 'step');
        const alterText = childText(pitchNode, 'alter') ?? '0';
        const octaveText = childText(pitchNode, 'octave');
        const alter = Number(alterText);
        const octave = Number(octaveText);
        if (
          step === undefined ||
          !Number.isSafeInteger(alter) ||
          !Number.isSafeInteger(octave)
        ) {
          throw new ValidationError('Invalid MusicXML pitch', '$.xml.note');
        }
        pitch = createSpelledPitch({
          letter: step as PitchLetter,
          accidental: alter,
          octave,
        });
      }
      const start = scaleTicks(measureCursor, divisions);
      melody.push(
        pitch === undefined
          ? Object.freeze({ kind: 'rest' as const, start, duration })
          : Object.freeze({ kind: 'note' as const, pitch, start, duration }),
      );
      measureCursor += durationTicks;
    }
    measureOffsetTicks = measureCursor;
  }

  const lastNote = melody.at(-1);
  const totalTicks =
    lastNote === undefined
      ? 0
      : ticksOf(lastNote.start) + ticksOf(lastNote.duration);
  const sorted = [...harmonies].sort((left, right) =>
    Number(ticksOf(left.start) - ticksOf(right.start)),
  );
  const chords = sorted.map((harmony, index) => {
    const next = sorted[index + 1];
    const end = next === undefined ? totalTicks : ticksOf(next.start);
    return Object.freeze({
      root: harmony.root,
      quality: harmony.quality,
      start: harmony.start,
      duration: scaleTicks(
        Math.max(0, end - ticksOf(harmony.start)),
        divisions,
      ),
    });
  });

  const document: {
    title: string;
    melody: typeof melody;
    chords: typeof chords;
    key?: ReturnType<typeof keyFromFifths>;
    meter?: typeof meter;
  } = { title, melody, chords };
  if (fifths !== undefined && mode !== undefined) {
    document.key = keyFromFifths(fifths, mode);
  }
  if (meter !== undefined) {
    document.meter = meter;
  }
  return validateScoreDocument(document);
}

function ticksOf(value: ExactTime): number {
  return (value.numerator * ADAPTER_TICKS_PER_QUARTER) / value.denominator;
}

function scaleTicks(ticks: number, divisions: number): ExactTime {
  const scaled = (ticks * ADAPTER_TICKS_PER_QUARTER) / divisions;
  if (!Number.isSafeInteger(scaled)) {
    throw new ValidationError(
      'MusicXML divisions must map to the 480-tick grid',
      '$.xml.divisions',
    );
  }
  return ticksToExactTime(scaled);
}
