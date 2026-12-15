/**
 * Where the web app sends its API calls (#1591).
 *
 * `VITE_API_URL` is an **origin**, not an API root: every generated path already begins with
 * `/api`, and `refreshTokenUrl` adds `/api/auth/refresh` to it. So an origin of
 * `https://api.example.com` yields `https://api.example.com/api/...`, and the default — no value
 * at all — yields `/api/...`, which the web Worker forwards to the API over its service binding.
 *
 * Same-origin is the default on purpose. It is what keeps the refresh cookie first-party, and a
 * missing variable used to throw instead, which made the safe configuration the hard one to reach.
 * An absolute origin stays supported for a deployment that keeps the two Workers on separate
 * hostnames.
 */
const configured = (import.meta.env.VITE_API_URL ?? "").trim()

/** An absolute http(s) origin, or "/" as an explicit way of saying same-origin. */
const ORIGIN = /^https?:\/\/[^/]+$/

if (configured !== "" && configured !== "/" && !ORIGIN.test(configured)) {
  throw new Error(
    `VITE_API_URL must be an origin such as https://api.example.com, or "/" for same-origin. ` +
      `Got "${configured}", which would put the API path in the base URL and produce /api/api/... .`
  )
}

const baseURL = configured === "/" ? "" : configured

export const API_CONFIG = {
  baseURL,

  refreshTokenUrl: `${baseURL}/api/auth/refresh`,

  auth: {
    refreshStatusCode: 401,
    refreshErrorCodes: ["UNAUTHENTICATED", "SERVER_ERROR"], // error code return by requireAuth when access token or session is invalid or expired
  },

  headers: {
    organizationId: "x-organization-id",
    language: "accept-language",
  },
}
