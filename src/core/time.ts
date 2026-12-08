import { ValidationError } from './errors.js';
import { validateRecord } from './validation.js';

/** An exact rational number with a positive denominator and reduced terms. */
export interface ExactTime {
  readonly numerator: number;
  readonly denominator: number;
}

function greatestCommonDivisor(left: number, right: number): number {
  let a = Math.abs(left);
  let b = Math.abs(right);
  while (b !== 0) {
    [a, b] = [b, a % b];
  }
  return a;
}

/** Construct a reduced exact rational value; denominator must be positive. */
export function createExactTime(
  numerator: number,
  denominator: number,
): ExactTime {
  if (
    !Number.isSafeInteger(numerator) ||
    !Number.isSafeInteger(denominator) ||
    denominator <= 0
  ) {
    throw new ValidationError('Invalid exact time', '$');
  }
  const divisor = greatestCommonDivisor(numerator, denominator);
  return Object.freeze({
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  });
}

/** Validate an unknown JSON-shaped rational value at the supplied error path. */
export function parseExactTime(input: unknown, path = '$'): ExactTime {
  try {
    const value = validateRecord(input, ['numerator', 'denominator']);
    if (
      typeof value.numerator !== 'number' ||
      typeof value.denominator !== 'number'
    ) {
      throw new ValidationError('Invalid exact time', '$');
    }
    return createExactTime(value.numerator, value.denominator);
  } catch (error) {
    if (error instanceof ValidationError) {
      const suffix = error.path === '$' ? '' : error.path.slice(1);
      throw new ValidationError(error.message, `${path}${suffix}`);
    }
    throw error;
  }
}

/** Add exact values and reject results outside JavaScript's safe integer range. */
export function addExactTime(left: ExactTime, right: ExactTime): ExactTime {
  const numerator =
    left.numerator * right.denominator + right.numerator * left.denominator;
  const denominator = left.denominator * right.denominator;
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new ValidationError(
      'Exact time arithmetic exceeds safe integer range',
      '$',
    );
  }
  return createExactTime(numerator, denominator);
}

/** Subtract exact values and reject results outside JavaScript's safe integer range. */
export function subtractExactTime(
  left: ExactTime,
  right: ExactTime,
): ExactTime {
  const numerator =
    BigInt(left.numerator) * BigInt(right.denominator) -
    BigInt(right.numerator) * BigInt(left.denominator);
  const denominator = BigInt(left.denominator) * BigInt(right.denominator);
  const maximum = BigInt(Number.MAX_SAFE_INTEGER);
  if (numerator > maximum || numerator < -maximum || denominator > maximum) {
    throw new ValidationError(
      'Exact time arithmetic exceeds safe integer range',
      '$',
    );
  }
  return createExactTime(Number(numerator), Number(denominator));
}

/** Compare two rational values without converting them to floating point. */
export function compareExactTime(
  left: ExactTime,
  right: ExactTime,
): -1 | 0 | 1 {
  const leftProduct = BigInt(left.numerator) * BigInt(right.denominator);
  const rightProduct = BigInt(right.numerator) * BigInt(left.denominator);
  return leftProduct < rightProduct ? -1 : leftProduct > rightProduct ? 1 : 0;
}

/** Serialize exact time as an integer or reduced `numerator/denominator`. */
export function exactTimeToString(value: ExactTime): string {
  return value.denominator === 1
    ? `${value.numerator}`
    : `${value.numerator}/${value.denominator}`;
}

/** Parse the integer or reduced-rational representation emitted by `exactTimeToString`. */
export function exactTimeFromString(input: unknown): ExactTime {
  if (typeof input !== 'string' || !/^-?\d+(?:\/\d+)?$/.test(input)) {
    throw new ValidationError('Invalid exact time', '$');
  }
  const [numeratorText, denominatorText] = input.split('/');
  const numerator = Number(numeratorText);
  const denominator =
    denominatorText === undefined ? 1 : Number(denominatorText);
  return createExactTime(numerator, denominator);
}
