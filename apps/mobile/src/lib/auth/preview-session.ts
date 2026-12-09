import { AuthResponseSchema, type AuthResponse } from "@avuny/contracts/user"
import { MyOrganizationListResponseSchema } from "@avuny/contracts/organization-user"
import { z } from "@avuny/zod"
import { apiClient, setAuthToken } from "../../api/client"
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
 * inlines at bundle time. It defaults off (unset) and is set ONLY by
 * the emulator-preview workflow, on the release-APK build step, when
 * the full capture set is enabled (workflow_dispatch input
 * `preview_captures`, or the repo variable PREVIEW_CAPTURES_ENABLED).
 * No shipped build path sets it: the eas.json profiles do not, and
 * nothing else in the repo reads this flag. When the flag is off,
 * `previewSignIn()` returns null without any network call and
 * `useSession()` behaves exactly as before (null until real auth
 * lands).
 *
 * Credentials: `preview@example.com` / `Passw0rd!-integration` are the
 * repo's existing deterministic TEST credentials (the password is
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

const PREVIEW_IDENTIFIER = "preview@example.com"
const PREVIEW_PASSWORD = "Passw0rd!-integration"

/** Build flag for the preview-only session hook. Off by default. */
export function isPreviewSessionEnabled(): boolean {
  return process.env.EXPO_PUBLIC_PREVIEW_SESSION === "1"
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
 * Mint a preview session through the real sign-in endpoint, gated on
 * the preview build flag. Never throws: any failure (flag off, sign-in
 * rejected, malformed body, no org) returns null and leaves no token
 * behind, so the app falls back to the sign-in scaffold.
 */
export async function previewSignIn(): Promise<Session | null> {
  if (!isPreviewSessionEnabled()) {
    return null
  }
  if (!inflight) {
    inflight = doPreviewSignIn().finally(() => {
      inflight = null
    })
  }
  return inflight
}

async function doPreviewSignIn(): Promise<Session | null> {
  try {
    const auth = parseAuthResponse(
      await apiClient.post("/auth/sign-in", {
        identifier: PREVIEW_IDENTIFIER,
        password: PREVIEW_PASSWORD,
      })
    )
    const accessToken = auth.tokens.accessToken
    const userId = auth.user.id

    setAuthToken(accessToken)
    await secureStore.set(SESSION_TOKEN_KEY, accessToken)

    const orgId = parseFirstOrgId(
      await apiClient.get("/organization-users/me/organizations")
    )
    if (!orgId) {
      await clearPreviewToken()
      return null
    }
    return { userId, orgId, accessToken }
  } catch {
    await clearPreviewToken()
    return null
  }
}

async function clearPreviewToken(): Promise<void> {
  setAuthToken(null)
  try {
    await secureStore.remove(SESSION_TOKEN_KEY)
  } catch {
    // Removing a token that was never stored must not fail sign-in.
  }
}
