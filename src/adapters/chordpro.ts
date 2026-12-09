import { ValidationError } from '../core/errors.js';
import { compareExactTime } from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { MelodyEvent } from '../core/melody.js';
import type { TimedChord } from '../harmony/chord.js';
import { parseChordSymbol, formatChordSymbol } from './document.js';
import {
  abcToKey,
  formatExactTime,
  formatPitchName,
  keyToAbc,
  parseExactTimeText,
  parsePitchName,
  validateScoreDocument,
  type ScoreDocument,
} from './document.js';

const MAX_CHORDPRO_LENGTH = 256 * 1024;
const MAX_LINES = 8192;

interface TimelineToken {
  readonly start: ExactTime;
  readonly order: number;
  readonly text: string;
}

/** Export a canonical score as ChordPro with namespaced exact-time directives. */
export function exportChordPro(input: unknown): string {
  const document = validateScoreDocument(input);
  const lines: string[] = [`{title: ${document.title.replace(/[{}]/g, '')}}`];
  if (document.key !== undefined) {
    lines.push(`{key: ${keyToAbc(document.key)}}`);
  }
  if (document.meter !== undefined) {
    lines.push(
      `{hh:meter:${document.meter.numerator}/${document.meter.denominator}}`,
    );
  }

  const tokens: TimelineToken[] = [];
  document.chords.forEach((chord) => {
    tokens.push({
      start: chord.start,
      order: 0,
      text: `{hh:chord:${formatExactTime(chord.start)}:${formatExactTime(
        chord.duration,
      )}:${chord.root.octave}} [${formatChordSymbol(chord)}]`,
    });
  });
  document.melody.forEach((event) => {
    const name = event.kind === 'note' ? formatPitchName(event.pitch) : '-';
    tokens.push({
      start: event.start,
      order: 1,
      text: `{hh:note:${formatExactTime(event.start)}:${formatExactTime(
        event.duration,
      )}} ${name}`,
    });
  });
  tokens.sort((left, right) => {
    const time = compareExactTime(left.start, right.start);
    return time !== 0 ? time : left.order - right.order;
  });
  lines.push(tokens.map((token) => token.text).join(' '));
  return `${lines.join('\n')}\n`;
}

/** Parse ChordPro produced by `exportChordPro` (or the same directive subset). */
export function parseChordPro(input: unknown): ScoreDocument {
  if (typeof input !== 'string') {
    throw new ValidationError('ChordPro input must be a string', '$');
  }
  if (input.length > MAX_CHORDPRO_LENGTH) {
    throw new ValidationError('ChordPro input exceeds 256 KiB', '$');
  }
  const lines = input.split(/\r?\n/);
  if (lines.length > MAX_LINES) {
    throw new ValidationError('ChordPro input exceeds 8192 lines', '$');
  }
  const body: string[] = [];
  let title = '';
  let key: ReturnType<typeof abcToKey> | undefined;
  let meter:
    { readonly numerator: number; readonly denominator: number } | undefined;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    if (
      !line.startsWith('{') ||
      line.startsWith('{hh:note:') ||
      line.startsWith('{hh:chord:')
    ) {
      body.push(line);
      continue;
    }
    if (line.startsWith('{hh:meter:')) {
      const parts = line.slice('{hh:meter:'.length, -1).split('/');
      const numerator = Number(parts[0]);
      const denominator = Number(parts[1]);
      if (
        parts.length !== 2 ||
        !Number.isSafeInteger(numerator) ||
        !Number.isSafeInteger(denominator)
      ) {
        throw new ValidationError('Invalid ChordPro meter', '$.meter');
      }
      meter = { numerator, denominator };
      continue;
    }
    const meta = /^\{([^:}]+):\s*(.*)\}$/.exec(line);
    if (meta === null) {
      throw new ValidationError('Malformed ChordPro directive', '$.chordpro');
    }
    const field = meta[1] ?? '';
    const value = (meta[2] ?? '').trim();
    if (field === 'title') {
      title = value.slice(0, 256);
    } else if (field === 'key') {
      key = abcToKey(value);
    } else if (field.startsWith('hh:')) {
      body.push(line);
    } else {
      throw new ValidationError('Unsupported ChordPro directive', `$.${field}`);
    }
  }

  const noteEvents: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly name: string;
  }[] = [];
  const chordEvents: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly octave: number;
    readonly label: string;
  }[] = [];
  const rawTokens = body
    .join(' ')
    .split(/\s+/)
    .filter((token) => token !== '');
  let pending:
    | {
        readonly kind: 'note' | 'chord';
        readonly start: ExactTime;
        readonly duration: ExactTime;
        readonly octave: number | undefined;
      }
    | undefined;

  rawTokens.forEach((token, index) => {
    const path = `$.chordpro[${index}]`;
    const directive = /^\{hh:(note|chord):([^:]+):([^:]+)(?::([^}]+))?\}$/.exec(
      token,
    );
    if (directive !== null) {
      const kind = directive[1] === 'chord' ? 'chord' : 'note';
      const start = parseExactTimeText(directive[2] ?? '', `${path}.start`);
      const duration = parseExactTimeText(
        directive[3] ?? '',
        `${path}.duration`,
      );
      const octave =
        directive[4] === undefined ? undefined : Number(directive[4]);
      pending = { kind, start, duration, octave };
      return;
    }
    if (pending === undefined) {
      throw new ValidationError('ChordPro token has no timing directive', path);
    }
    if (pending.kind === 'note') {
      noteEvents.push({
        start: pending.start,
        duration: pending.duration,
        name: token,
      });
    } else {
      const match = /^\[(.+)\]$/.exec(token);
      if (match === null) {
        throw new ValidationError(
          'ChordPro chord token must be bracketed',
          path,
        );
      }
      chordEvents.push({
        start: pending.start,
        duration: pending.duration,
        octave: pending.octave ?? 4,
        label: match[1] ?? '',
      });
    }
    pending = undefined;
  });

  if (pending !== undefined) {
    throw new ValidationError(
      'Dangling ChordPro timing directive',
      '$.chordpro',
    );
  }

  const document: {
    title: string;
    melody: readonly MelodyEvent[];
    chords: readonly TimedChord[];
    key?: ReturnType<typeof abcToKey>;
    meter?: { readonly numerator: number; readonly denominator: number };
  } = {
    title,
    melody: buildMelody(noteEvents),
    chords: buildChords(chordEvents),
  };
  if (key !== undefined) {
    document.key = key;
  }
  if (meter !== undefined) {
    document.meter = meter;
  }
  return validateScoreDocument(document);
}

function buildMelody(
  events: readonly {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly name: string;
  }[],
): readonly MelodyEvent[] {
  return Object.freeze(
    events.map((event, index) => {
      if (event.name === '-') {
        return Object.freeze({
          kind: 'rest' as const,
          start: event.start,
          duration: event.duration,
        });
      }
      return Object.freeze({
        kind: 'note' as const,
        pitch: parsePitchName(event.name, `$.chordpro.note[${index}]`),
        start: event.start,
        duration: event.duration,
      });
    }),
  );
}

function buildChords(
  chords: readonly {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly octave: number;
    readonly label: string;
  }[],
): readonly TimedChord[] {
  return Object.freeze(
    chords.map((chord, index) => {
      const parsed = parseChordSymbol(
        chord.label,
        `$.chordpro.chord[${index}]`,
      );
      return Object.freeze({
        root: createSpelledPitch({ ...parsed.root, octave: chord.octave }),
        quality: parsed.quality,
        start: chord.start,
        duration: chord.duration,
      });
    }),
  );
}
