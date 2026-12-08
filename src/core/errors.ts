/** Stable machine-readable error codes exposed by the public API. */
export type CoreErrorCode = 'INVALID_INPUT';

/** An input error with a stable code and a JSONPath-like location. */
export class ValidationError extends Error {
  readonly code: CoreErrorCode = 'INVALID_INPUT';

  constructor(
    message: string,
    readonly path: string,
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}
