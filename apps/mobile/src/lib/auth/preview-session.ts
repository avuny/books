import { AuthResponseSchema, type AuthResponse } from "@avuny/contracts/user"
import { MyOrganizationListResponseSchema } from "@avuny/contracts/organization-user"
import { z } from "@avuny/zod"
import { setAuthToken } from "../../api/client"
import { secureStore } from "./secure-store"
import { SESSION_TOKEN_KEY, type Session } from "./session"

/**
 * Preview-only session hook — option (b) from #788 comment 7438318221,
 * approved in the Decisions log on #479 (Khaled, verified message
 * 2026-12-09 14:24 EET): the emulator job may inject a session through
 * a preview-only, dev-only hook that is build-flag gated and never
 * present in a shipped build; real auth wiring is its own follow-up.
 *
 * Shape (fixed by apps/mobile/docs/emulator-preview.md): the hook signs
 * in fresh at launch with the deterministic preview credentials the
 * test seed creates (`preview@example.com`, see
 * apps/server/src/api/test-support/preview-seed.ts), installs the
 * server-issued token in SecureStore under SESSION_TOKEN_KEY and in the
 * API client, and resolves the org from
 * GET /organization-users/me/organizations (first org wins — the
 * preview user belongs to exactly one org). No org selection UI, no
 * fabricated token: the session is minted by the real sign-in endpoint
 * against the disposable test database.
 *
 * Gate: `EXPO_PUBLIC_PREVIEW_SESSION=1`, a build-time env var Metro
 * inlines at bundle time, plus the preview credentials as build-time
 * env vars (`EXPO_PUBLIC_PREVIEW_IDENTIFIER`,
 * `EXPO_PUBLIC_PREVIEW_PASSWORD`). All three default off (unset) and
 * are set ONLY by the emulator-preview workflow, on the release-APK
 * build step, when the full capture set is enabled (workflow_dispatch
 * input `preview_captures`, or the repo variable
 * PREVIEW_CAPTURES_ENABLED). No shipped build path sets them: the
 * eas.json profiles do not, and nothing else in the repo reads these
 * variables. With the flag off the bundle contains no preview
 * credential literals at all (verifiable by grepping the exported
 * bundle — the credentials arrive only through the env vars, never
 * from a literal in this file), and `previewSignIn()` returns null
 * without any network call, so `useSession()` behaves exactly as
 * before (null until real auth lands).
 *
 * Credentials: the values the workflow passes are the deterministic
 * TEST credentials the seed creates (`preview@example.com` and the
 * `DEFAULT_PASSWORD` in apps/server/src/api/test-support/factories.ts)
 * for a disposable test database that the seed rebuilds from scratch.
 * They are not real user credentials and must never be pointed at a
 * real database. The seed's own manifest carries the same values.
 *
 * Import cycle note: session.ts imports previewSignIn from here, and
 * this file imports SESSION_TOKEN_KEY / Session from session.ts. Both
 * modules only touch the imported bindings at call time (never during
 * module evaluation), so the cycle is benign.
 */

/**
 * Preview credentials arrive ONLY through the build-time env vars the
 * emulator workflow sets (see the module comment). They are never
 * literals in this file, so a build without them contains no preview
 * credential at all.
 */
function previewCredentials(): {
  identifier: string
  password: string
} | null {
  const identifier = process.env.EXPO_PUBLIC_PREVIEW_IDENTIFIER
  const password = process.env.EXPO_PUBLIC_PREVIEW_PASSWORD
  if (!identifier || !password) {
    return null
  }
  return { identifier, password }
}

/** Build flag for the preview-only session hook. Off by default. */
export function isPreviewSessionEnabled(): boolean {
  return (
    process.env.EXPO_PUBLIC_PREVIEW_SESSION === "1" &&
    previewCredentials() !== null
  )
}

const AuthResponseEnvelopeSchema = z.object({
  success: z.literal(true),
  data: AuthResponseSchema,
})

const MyOrganizationsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: MyOrganizationListResponseSchema,
})

function parseAuthResponse(body: unknown): AuthResponse {
  return AuthResponseEnvelopeSchema.parse(body).data
}

function parseFirstOrgId(body: unknown): string | null {
  const orgs = MyOrganizationsEnvelopeSchema.parse(body).data.items
  return orgs[0]?.orgId ?? null
}

/**
 * One in-flight preview sign-in is shared between the two useSession
 * call sites (app root + OrgProvider, mounted together at launch),
 * so the emulator run signs in once. The promise clears itself when
 * it settles, so a later launch retries rather than reusing a stale
 * attempt.
 */
let inflight: Promise<Session | null> | null = null

/**
 * True from the first render of a preview build until the first sign-in
 * attempt has settled. The index route uses it to hold its redirect for
 * that moment: the route redirects on render, the preview session arrives
 * one request later, and by then the route has already sent the app to
 * the sign-in scaffold and unmounted, so a preview build that signs in
 * correctly still showed the scaffold (capture run 48539315632: sign-in
 * ok, org resolved, and the flow's first assert still found "Welcome
 * back"). Always false when the preview flag is off, so a shipped build
 * redirects exactly as before.
 */
let settled = false

export function isPreviewSessionPending(): boolean {
  return isPreviewSessionEnabled() && !settled
}

/**
 * Mint a preview session through the real sign-in endpoint, gated on
 * the preview build flag. Never throws: any failure (flag off, sign-in
 * rejected, malformed body, no org) returns null and leaves no token
 * behind, so the app falls back to the sign-in scaffold.
 */
export async function previewSignIn(): Promise<Session | null> {
  // TEMPORARY launch probe (capture run 48472313387): the hook is a
  // black box — it never throws and never logs, so when the session
  // stays null there is no trace of whether the flag was off, the
  // sign-in was rejected, or the network failed. These logs show the
  // exact stop point in logcat. Remove once the capture run is green.
  // They never print the password or the token.
  console.log(
    "[preview-probe] hook: enabled=",
    isPreviewSessionEnabled(),
  )
  if (!isPreviewSessionEnabled()) {
    return null
  }
  if (!inflight) {
    inflight = doPreviewSignIn().finally(() => {
      inflight = null
      settled = true
    })
  }
  return inflight
}

/** The handful of XMLHttpRequest members this file touches. */
interface TextRequest {
  open: (method: string, url: string) => void
  setRequestHeader: (name: string, value: string) => void
  send: (body?: string | null) => void
  responseType: string
  timeout: number
  status: number
  response: unknown
  onload: (() => void) | null
  onerror: (() => void) | null
  ontimeout: (() => void) | null
}

/**
 * The hook's own request path. It deliberately does not go through the
 * app's shared API client: this run is about the native build and the
 * capture set, and the hook must still sign in when the client's module
 * state is what is broken. The real-client wiring stays a follow-up (see
 * apps/mobile/docs/emulator-preview.md).
 *
 * It uses XMLHttpRequest with `responseType = "text"` rather than
 * `fetch`. React Native's fetch polyfill asks for a blob response, and on
 * a release build the native blob module throws "Value is undefined,
 * expected a String" from `__blobCollectorProvider` while it builds that
 * blob. That message says nothing about the request and hid the real
 * state for four runs (capture run 48532204239). Asking for text keeps
 * the response a plain string, so a non-2xx status reaches the caller
 * with its body instead of being replaced by a native error.
 */
function previewBaseUrl(): string {
  const base = process.env.EXPO_PUBLIC_API_URL
  return typeof base === "string" ? base : ""
}

function previewRequest(
  method: "GET" | "POST",
  path: string,
  body?: string,
  token?: string
): Promise<{ status: number; text: string }> {
  const url = `${previewBaseUrl()}${path}`
  return new Promise((resolve, reject) => {
    // Read the constructor off the global rather than naming the DOM type, so this file does not
    // depend on which ambient lib the app's tsconfig pulls in.
    const Xhr = (
      globalThis as unknown as { XMLHttpRequest: new () => TextRequest }
    ).XMLHttpRequest
    const request = new Xhr()
    request.open(method, url)
    request.responseType = "text"
    request.timeout = 15000
    request.setRequestHeader("Accept", "application/json")
    if (method === "POST") {
      request.setRequestHeader("Content-Type", "application/json")
    }
    if (typeof token === "string" && token.length > 0) {
      request.setRequestHeader("Authorization", `Bearer ${token}`)
    }
    request.onload = () => {
      const text = typeof request.response === "string" ? request.response : ""
      resolve({ status: request.status, text })
    }
    request.onerror = () => reject(new Error(`network error: ${method} ${url}`))
    request.ontimeout = () => reject(new Error(`timed out: ${method} ${url}`))
    console.log("[preview-probe] hook: request", method, url)
    request.send(typeof body === "string" ? body : null)
  })
}

/** Anything that looks like a credential in a body, so a refusal can be logged without it. */
function redact(body: string): string {
  return body.replace(
    /("(?:accessToken|refreshToken|token|password|secret)"\s*:\s*")[^"]*(")/gi,
    "$1[redacted]$2"
  )
}

/**
 * The keys and types of a parsed body, never its values. A successful
 * sign-in body carries the access token, so it must not reach a log: a CI
 * log is readable long after the token has expired, and "it was only a
 * test token" is not a reason to print one.
 */
function shapeOf(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) {
    return [`array(${value.length})`]
  }
  if (value !== null && typeof value === "object") {
    if (depth >= 2) {
      return "object"
    }
    const shape: Record<string, unknown> = {}
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      shape[key] = shapeOf(inner, depth + 1)
    }
    return shape
  }
  return typeof value
}

async function previewFetch(
  method: "GET" | "POST",
  path: string,
  body?: string,
  token?: string
): Promise<unknown> {
  const { status, text } = await previewRequest(method, path, body, token)
  if (status < 200 || status >= 300) {
    const detail = redact(text).slice(0, 200)
    console.log("[preview-probe] hook: refused", method, path, status, detail)
    throw new Error(`${method} ${path} answered ${status}: ${detail}`)
  }
  const parsed = JSON.parse(text) as unknown
  console.log(
    "[preview-probe] hook: response",
    method,
    path,
    status,
    JSON.stringify(shapeOf(parsed))
  )
  return parsed
}

async function doPreviewSignIn(): Promise<Session | null> {
  try {
    const credentials = previewCredentials()
    if (!credentials) {
      console.log("[preview-probe] hook: no credentials in bundle")
      return null
    }
    console.log(
      "[preview-probe] hook: signing in as",
      credentials.identifier,
    )
    // Own request path, not the shared client: see previewRequest above.
    const auth = parseAuthResponse(
      await previewFetch(
        "POST",
        "/auth/sign-in",
        JSON.stringify({
          identifier: credentials.identifier,
          password: credentials.password,
        })
      )
    )
    const accessToken = auth.tokens.accessToken
    const userId = auth.user.id
    console.log("[preview-probe] hook: sign-in ok, user=", userId)

    setAuthToken(accessToken)

    // The capture run does not need the token on disk: the in-memory
    // session is what renders the app for the screenshots. Persisting
    // it is best effort, and it must never be the thing that ends the
    // sign-in. Run 48486104741 on head eed25c7d died here with Expo's
    // "Value is undefined, expected a String" from the secure-store
    // native module, which turned a working sign-in into a signed-out
    // scaffold with no clue which argument was missing.
    if (typeof SESSION_TOKEN_KEY !== "string") {
      console.log(
        "[preview-probe] hook: session key is not a string, skipping persistence",
        typeof SESSION_TOKEN_KEY,
      )
    } else {
      try {
        await secureStore.set(SESSION_TOKEN_KEY, accessToken)
      } catch (error) {
        console.log(
          "[preview-probe] hook: could not persist the token, continuing",
          error instanceof Error ? error.message : String(error),
        )
      }
    }

    const orgId = parseFirstOrgId(
      await previewFetch(
        "GET",
        "/organization-users/me/organizations",
        undefined,
        accessToken
      )
    )
    if (!orgId) {
      console.log("[preview-probe] hook: sign-in ok but no org")
      await clearPreviewToken()
      return null
    }
    console.log("[preview-probe] hook: org=", orgId)
    return { userId, orgId, accessToken }
  } catch (error) {
    const failure = error instanceof Error ? error : undefined
    console.log(
      "[preview-probe] hook: failed",
      failure ? `${failure.name}: ${failure.message}` : String(error)
    )
    console.log("[preview-probe] hook: stack", failure?.stack ?? "no stack")
    await clearPreviewToken()
    return null
  }
}

async function clearPreviewToken(): Promise<void> {
  setAuthToken(null)
  if (typeof SESSION_TOKEN_KEY !== "string") {
    return
  }
  try {
    await secureStore.remove(SESSION_TOKEN_KEY)
  } catch {
    // Removing a token that was never stored must not fail sign-in.
  }
}
