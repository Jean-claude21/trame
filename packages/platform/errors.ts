/**
 * An error a person may see. It carries a code the interface translates (`spec.not_found`), never
 * a raw message, and the HTTP status that goes with it.
 */
export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number = 400,
  ) {
    super(code);
    this.name = 'AppError';
  }
}

export interface ErrorBody {
  error: { code: string };
}

/** The body sent for any error: known codes pass through, anything else becomes `internal`. */
export function toErrorBody(error: unknown): { status: number; body: ErrorBody } {
  if (error instanceof AppError)
    return { status: error.status, body: { error: { code: error.code } } };
  return { status: 500, body: { error: { code: 'internal' } } };
}
