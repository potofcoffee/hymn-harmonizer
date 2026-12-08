import { ValidationError } from './errors.js';

/** Validate an unknown value as an object containing the required own fields. */
export function validateRecord(
  value: unknown,
  requiredFields: readonly string[],
  path = '$',
): Readonly<Record<string, unknown>> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  ) {
    throw new ValidationError('Expected a plain object', path);
  }

  const record = value as Record<string, unknown>;
  for (const field of requiredFields) {
    if (!Object.hasOwn(record, field)) {
      throw new ValidationError(
        `Missing required field: ${field}`,
        `${path}.${field}`,
      );
    }
  }
  return record;
}
