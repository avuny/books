import { useEffect, useState } from "react"
import { setAuthToken } from "../../api/client"
import { secureStore } from "./secure-store"
import { isPreviewSessionPending, previewSignIn } from "./preview-session"

export interface Session {
  userId: string
  orgId: string
  accessToken: string
}

/**
 * Session. Tokens live in expo-secure-store (iOS Keychain /
 * Android Keystore), never in SQLite, never in the bundle.
 * A refresh token may expire while the phone is offline for weeks:
 * keep the outbox, prompt re-auth, resume. Never clear local
 * data on a 401. Warn before sign-out deletes a DB with pending writes.
 * Scaffold only: this hook returns no session until wired — except in
 * a preview build, where the preview-only session hook
 * (./preview-session, option (b), #788) signs in fresh at launch
 * when the EXPO_PUBLIC_PREVIEW_SESSION build flag is set. The flag
 * defaults off and is never set in a shipped build.
 */
export function useSession(): { session: Session | null; pending: boolean } {
  const [session, setSession] = useState<Session | null>(null)
  // Only ever true in a preview build, and only until the first attempt
  // settles (see isPreviewSessionPending). A shipped build starts false.
  const [pending, setPending] = useState(isPreviewSessionPending())

  useEffect(() => {
    let cancelled = false
    previewSignIn().then((preview) => {
      if (!cancelled) {
        setSession(preview)
        setPending(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  return { session, pending }
}

/**
 * SecureStore key for the access token. Sign-in does not write it
 * yet (auth is scaffold — `useSession()` always returns null and
 * `setAuthToken` is never called with a real token), so today there
 * is nothing stored under this key; the key exists so sign-in and
 * sign-out agree on where the token lives when auth lands, and so
 * sign-out already removes a token stored by a future build.
 */
export const SESSION_TOKEN_KEY = "avuny.accessToken"

/**
 * Sign out through the path the More screen guards: clear the
 * in-memory bearer the API client sends (`setAuthToken(null)`) and
 * remove any stored token. This deliberately does NOT wipe the
 * local SQLite database or the outbox — the pending-writes guard
 * (`getSignOutWarning`, run by the More screen before this is
 * called) is what stops a sign-out that would lose captures; a
 * 401 alone must never wipe either. The route navigates to
 * `/(auth)/sign-in` after this resolves.
 *
 * Residual auth gap (not faked): there is no real session to end
 * yet — `useSession()` always returns null, no sign-in writes a
 * token, and the root redirect already forces the sign-in scaffold
 * on launch. Until auth is wired, this clears the only token the
 * app can hold and returns the user to sign-in; it cannot revoke
 * anything server-side because nothing was ever issued.
 */
export async function signOut(): Promise<void> {
  setAuthToken(null)
  try {
    await secureStore.remove(SESSION_TOKEN_KEY)
  } catch {
    // SecureStore removal failing must not block leaving the session.
  }
}
