/**
 * The text of anything that was thrown or rejected: an `Error`'s message, or
 * the value written out. Shared so the app and the daemon say the same thing
 * about the same failure.
 */
export function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
