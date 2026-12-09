import { ValidationError } from '../core/errors.js';
import { createSpelledPitch } from '../core/pitch.js';
import type { PitchLetter, SpelledPitch } from '../core/pitch.js';
import { createExactTime } from '../core/time.js';
import type { ExactTime } from '../core/time.js';
import {
  abcToKey,
  formatChordSymbol,
  formatExactTime,
  keyToAbc,
  parseChordSymbol,
  parseExactTimeText,
  validateScoreDocument,
  type ScoreDocument,
} from './document.js';

const MAX_ABC_LENGTH = 256 * 1024;
const MAX_ABC_LINES = 8192;
const DEFAULT_METER = { numerator: 4, denominator: 4 };
const DEFAULT_KEY = 'C';

/** Export a canonical score as ABC 2.1 with exact-time chord annotations. */
export function exportAbc(input: unknown): string {
  const document = validateScoreDocument(input);
  const meter = document.meter ?? DEFAULT_METER;
  const lines = [
    'X:1',
    `T:${document.title.replace(/[\r\n]/g, ' ')}`,
    `M:${meter.numerator}/${meter.denominator}`,
    'L:1/4',
    `K:${document.key === undefined ? DEFAULT_KEY : keyToAbc(document.key)}`,
  ];
  for (const chord of document.chords) {
    lines.push(
      `%%HH chord ${formatExactTime(chord.start)} ${formatExactTime(
        chord.duration,
      )} ${formatChordSymbol(chord)} ${chord.root.octave}`,
    );
  }
  const chordAtStart = new Map<string, string>();
  for (const chord of document.chords) {
    chordAtStart.set(
      `${chord.start.numerator}/${chord.start.denominator}`,
      formatChordSymbol(chord),
    );
  }
  const notes: string[] = [];
  for (const event of document.melody) {
    const chordName = chordAtStart.get(
      `${event.start.numerator}/${event.start.denominator}`,
    );
    if (chordName !== undefined) {
      notes.push(`"${chordName}"`);
    }
    notes.push(
      event.kind === 'note'
        ? pitchToAbc(event.pitch, event.duration)
        : `z${durationToAbc(event.duration)}`,
    );
  }
  lines.push(notes.join(' '));
  return `${lines.join('\n')}\n`;
}

function accidentalToAbc(pitch: SpelledPitch): string {
  if (pitch.accidental > 0) {
    return '^'.repeat(pitch.accidental);
  }
  return '_'.repeat(-pitch.accidental);
}

function durationToAbc(duration: ExactTime): string {
  if (duration.denominator === 1 && duration.numerator === 1) {
    return '';
  }
  return duration.denominator === 1
    ? `${duration.numerator}`
    : `${duration.numerator}/${duration.denominator}`;
}

function pitchToAbc(pitch: SpelledPitch, duration: ExactTime): string {
  if (pitch.octave < 2 || pitch.octave > 6) {
    throw new ValidationError(
      'ABC pitch octave must be 2 through 6',
      '$.melody',
    );
  }
  const octaveMark =
    pitch.octave === 4
      ? ''
      : pitch.octave > 4
        ? "'".repeat(pitch.octave - 4)
        : ','.repeat(4 - pitch.octave);
  return `${accidentalToAbc(pitch)}${pitch.letter}${octaveMark}${durationToAbc(
    duration,
  )}`;
}

/** Parse ABC 2.1 exported by `exportAbc` or a compatible narrow subset. */
export function parseAbc(input: unknown): ScoreDocument {
  if (typeof input !== 'string') {
    throw new ValidationError('ABC input must be a string', '$');
  }
  if (input.length > MAX_ABC_LENGTH) {
    throw new ValidationError('ABC input exceeds 256 KiB', '$');
  }
  const lines = input.split(/\r?\n/);
  if (lines.length > MAX_ABC_LINES) {
    throw new ValidationError('ABC input exceeds 8192 lines', '$');
  }
  let title = '';
  let meter = DEFAULT_METER;
  let unit = createExactTime(1, 4);
  let keyText = DEFAULT_KEY;
  let keyWasPresent = false;
  const chordAnnotations: {
    readonly start: ExactTime;
    readonly duration: ExactTime;
    readonly label: string;
    readonly octave: number;
  }[] = [];
  const body: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('%')) {
      const annotation = /^%%HH\s+chord\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/.exec(
        line,
      );
      if (annotation !== null) {
        const octave = Number(annotation[4]);
        chordAnnotations.push({
          start: parseExactTimeText(annotation[1] ?? '', '$.abc.chord.start'),
          duration: parseExactTimeText(
            annotation[2] ?? '',
            '$.abc.chord.duration',
          ),
          label: annotation[3] ?? '',
          octave,
        });
      }
      continue;
    }
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (field === null) {
      body.push(line);
      continue;
    }
    const name = field[1];
    const value = (field[2] ?? '').trim();
    if (name === 'T') {
      title = value.slice(0, 256);
    } else if (name === 'M') {
      const parts = value.split('/');
      const numerator = Number(parts[0]);
      const denominator = Number(parts[1] ?? '4');
      if (
        parts.length !== 2 ||
        !Number.isSafeInteger(numerator) ||
        !Number.isSafeInteger(denominator) ||
        numerator < 1 ||
        denominator < 1
      ) {
        throw new ValidationError('Invalid ABC meter', '$.meter');
      }
      meter = { numerator, denominator };
    } else if (name === 'L') {
      const parts = value.split('/');
      const numerator = Number(parts[0]);
      const denominator = Number(parts[1] ?? '1');
      if (
        parts.length !== 2 ||
        !Number.isSafeInteger(numerator) ||
        !Number.isSafeInteger(denominator) ||
        numerator < 1 ||
        denominator < 1
      ) {
        throw new ValidationError('Invalid ABC unit length', '$.abc.L');
      }
      unit = createExactTime(numerator, denominator);
    } else if (name === 'K') {
      keyText = value;
      keyWasPresent = true;
    }
  }

  const melody: {
    readonly kind: 'note' | 'rest';
    readonly pitch?: SpelledPitch;
    readonly start: ExactTime;
    readonly duration: ExactTime;
  }[] = [];
  let cursor = createExactTime(0, 1);
  const tokens = body
    .join(' ')
    .split(/\s+/)
    .filter((token) => token !== '');
  for (const token of tokens) {
    if (token.startsWith('"') && token.endsWith('"')) {
      continue;
    }
    const parsed =
      token === 'z' || token.startsWith('z')
        ? parseAbcRest(token, unit)
        : parseAbcNote(token, unit);
    melody.push({ ...parsed, start: cursor });
    cursor = addExact(cursor, parsed.duration);
  }

  const chords = chordAnnotations.map((annotation) => {
    const chord = parseChordSymbol(annotation.label, '$.abc.chord');
    return {
      root: createSpelledPitch({
        ...chord.root,
        octave: Number.isSafeInteger(annotation.octave) ? annotation.octave : 4,
      }),
      quality: chord.quality,
      start: annotation.start,
      duration: annotation.duration,
    };
  });

  const document: {
    title: string;
    melody: readonly {
      readonly kind: 'note' | 'rest';
      readonly pitch?: SpelledPitch;
      readonly start: ExactTime;
      readonly duration: ExactTime;
    }[];
    chords: readonly {
      readonly root: SpelledPitch;
      readonly quality: ReturnType<typeof parseChordSymbol>['quality'];
      readonly start: ExactTime;
      readonly duration: ExactTime;
    }[];
    key?: ReturnType<typeof abcToKey>;
    meter: typeof meter;
  } = { title, melody, chords, meter };
  if (keyWasPresent) {
    document.key = abcToKey(keyText);
  }
  return validateScoreDocument(document);
}

function addExact(left: ExactTime, right: ExactTime): ExactTime {
  const numerator =
    left.numerator * right.denominator + right.numerator * left.denominator;
  const denominator = left.denominator * right.denominator;
  return createExactTime(numerator, denominator);
}

function scaleDuration(value: ExactTime, unit: ExactTime): ExactTime {
  // ABC's L field is a note value; L:1/4 is one quarter, so multiply by four.
  return createExactTime(
    value.numerator * unit.numerator * 4,
    value.denominator * unit.denominator,
  );
}

function parseDurationToken(
  text: string,
  unit: ExactTime,
  path: string,
): ExactTime {
  if (text === '') {
    return scaleDuration(createExactTime(1, 1), unit);
  }
  if (!/^\d+(?:\/\d+)?$/.test(text)) {
    throw new ValidationError('Invalid ABC duration', path);
  }
  const [numerator, denominator] = text.split('/');
  return scaleDuration(
    createExactTime(
      Number(numerator),
      denominator === undefined ? 1 : Number(denominator),
    ),
    unit,
  );
}

function parseAbcRest(
  token: string,
  unit: ExactTime,
): {
  readonly kind: 'rest';
  readonly duration: ExactTime;
} {
  return Object.freeze({
    kind: 'rest' as const,
    duration: parseDurationToken(token.slice(1), unit, '$.abc.rest'),
  });
}

function parseAbcNote(
  token: string,
  unit: ExactTime,
): {
  readonly kind: 'note';
  readonly pitch: SpelledPitch;
  readonly duration: ExactTime;
} {
  const match = /^(\^*|_*=*|)([A-Ga-g])([',]*)(.*)$/.exec(token);
  if (match === null) {
    throw new ValidationError('Invalid ABC note', '$.abc.note');
  }
  const accidentalText = match[1] ?? '';
  const letterText = match[2] ?? '';
  const octaveText = match[3] ?? '';
  const accidental = accidentalText.startsWith('^')
    ? accidentalText.length
    : accidentalText.startsWith('_')
      ? -accidentalText.length
      : 0;
  const baseOctave = letterText === letterText.toUpperCase() ? 4 : 5;
  const octave =
    baseOctave +
    (octaveText.match(/'/g)?.length ?? 0) -
    (octaveText.match(/,/g)?.length ?? 0);
  return Object.freeze({
    kind: 'note' as const,
    pitch: createSpelledPitch({
      letter: letterText.toUpperCase() as PitchLetter,
      accidental,
      octave,
    }),
    duration: parseDurationToken(match[4] ?? '', unit, '$.abc.note.duration'),
  });
}
