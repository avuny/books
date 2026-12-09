/** The HTTP status of an axios/orval error, or `undefined` when it never reached the server. */
export function httpStatusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const response = (error as { response?: unknown }).response
  if (typeof response !== "object" || response === null) return undefined
  const status = (response as { status?: unknown }).status
  return typeof status === "number" ? status : undefined
}

/**
 * True only when the server itself said the caller is not signed in.
 *
 * The organization layout used to treat every unsuccessful `/me` as "signed out" and redirect
 * to `/auth/sign-in`, which is why a failed request looked like a signed-out user and a blank
 * page (#1110). A 403 is a signed-in user being refused, a 404 or 500 is a request that failed,
 * and a network error never reached the server: none of those may throw the session away.
 */
export function isSignedOut(error: unknown): boolean {
  return httpStatusOf(error) === 401
}
