/** Postgres error helpers. Drizzle surfaces the driver error unchanged. */

interface PgError {
  code?: string;
  constraint?: string;
  message?: string;
}

const UNIQUE_VIOLATION = "23505";

// Drizzle wraps driver errors, so the Postgres fields live on `cause` rather
// than the error it throws. Walk the chain instead of assuming a depth.
function* causeChain(error: unknown): Generator<PgError> {
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    yield current as PgError;
    current = (current as { cause?: unknown }).cause;
  }
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  for (const link of causeChain(error)) {
    if (link?.code !== UNIQUE_VIOLATION) continue;
    if (!constraint) return true;
    if (link.constraint === constraint) return true;
    if (link.message?.includes(constraint)) return true;
  }
  return false;
}
