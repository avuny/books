const ACCESS_TOKEN_KEY = "accessToken"

/**
 * Whether this tab has ever held a session (#1643).
 *
 * Read from storage at load so a reload of a signed-in tab still counts, and set whenever a token
 * is stored. `removeAccessToken` deliberately does not clear it: a tab whose token was dropped is
 * the tab that has something to lose, and that is the state the #1555 notice is for. A sign-out is followed by a reload, which re-reads storage and starts silent again.
 */
let sessionEstablished =
  typeof localStorage !== "undefined" &&
  localStorage.getItem(ACCESS_TOKEN_KEY) !== null

export const tokenStorage = {
  getAccessToken(): string | null {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY)
    if (!token || token === "undefined" || token === "null") {
      return null
    }
    return token
  },

  setAccessToken(token: string | null | undefined) {
    if (!token || token === "undefined" || token === "null") {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
      return
    }
    localStorage.setItem(ACCESS_TOKEN_KEY, token)
    sessionEstablished = true
  },

  removeAccessToken() {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
  },

  /** Has this tab held a session since it loaded? */
  hasEverHadSession(): boolean {
    return sessionEstablished
  },
}
