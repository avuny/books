/**
 * Map a failed API call to the text the user should see. Pure helpers,
 * no I/O — unit-testable.
 *
 * Order: the contracts error copy for the server's error code when it
 * exists (`<namespace>:errors.<CODE>`, same copy the web shows), else
 * the server's own localised reason (`ApiError.serverMessage`), else
 * null — the caller then shows the generic copy. The technical
 * `METHOD path failed with status` fallback on `ApiError.message` is
 * never returned here and must never be shown to the user.
 */
import { ApiError } from '../api/client';

type Translate = (key: string, fallback: string) => string;

export function serverErrorMessage(
  error: unknown,
  t: Translate,
  namespace: string,
): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code) {
    const localized = t(`${namespace}:errors.${error.code}`, '');
    if (localized) return localized;
  }
  return error.serverMessage;
}

/**
 * Display text for a failed mutation: the server reason when the call
 * reached the server, else the generic copy. A 403 keeps the caller's
 * permission copy (the server reason for a 403 is the generic
 * permission-denied text, not a field-level reason).
 */
export function mutationErrorMessage(
  error: unknown,
  t: Translate,
  namespace: string,
  permissionMessage: string,
  genericMessage: string,
): string {
  if (error instanceof ApiError && error.status === 403) {
    return permissionMessage;
  }
  return serverErrorMessage(error, t, namespace) ?? genericMessage;
}
