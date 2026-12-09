import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// The real secure-store pulls in expo-secure-store → react-native
// (Flow source), which vitest cannot parse. The codebase pattern
// is to mock the wrapper per test file (see db-key.test.ts).
const mockSecureStore = vi.hoisted(() => {
  const sets: Array<[string, string]> = []
  const removes: string[] = []
  let value: string | null = null
  return {
    sets,
    removes,
    value: () => value,
    get: async () => value,
    set: async (key: string, next: string) => {
      sets.push([key, next])
      value = next
    },
    remove: async (key: string) => {
      removes.push(key)
      value = null
    },
  }
})

vi.mock("../secure-store", () => ({
  secureStore: mockSecureStore,
}))

process.env.EXPO_PUBLIC_API_URL = "http://localhost:3000/api"

const { getAuthToken, setAuthToken } = await import("../../../api/client")
const { SESSION_TOKEN_KEY } = await import("../session")
const { isPreviewSessionEnabled, previewSignIn } =
  await import("../preview-session")

const USER_ID = "11111111-1111-4111-8111-111111111111"
const ORG_ID = "22222222-2222-4222-8222-222222222222"
const MEMBERSHIP_ID = "33333333-3333-4333-8333-333333333333"
const TOKEN = "preview-access-token"

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

function authBody() {
  return {
    success: true,
    data: {
      user: {
        id: USER_ID,
        name: "Preview Owner",
        identifier: "preview@example.com",
        identifierType: "email",
        avatarUrl: null,
        platformRole: "user",
      },
      tokens: {
        accessToken: TOKEN,
        accessTokenExpiresAt: "2099-01-01T00:00:00.000Z",
      },
    },
  }
}

function orgsBody() {
  return {
    success: true,
    data: {
      items: [
        {
          membershipId: MEMBERSHIP_ID,
          orgId: ORG_ID,
          code: "preview-org",
          name: "Preview Org",
          orgStatus: "active",
          lastAccessedAt: null,
        },
      ],
    },
  }
}

/** Fetch stub that answers the preview sign-in, then the org list. */
function stubPreviewFetch(
  options: {
    signInStatus?: number
    signInBody?: unknown
    orgsBody?: unknown
  } = {}
) {
  const calls: string[] = []
  const signInStatus = options.signInStatus ?? 200
  const signInBody = options.signInBody ?? authBody()
  const orgs = options.orgsBody ?? orgsBody()
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url)
      if (url.endsWith("/auth/sign-in")) {
        return jsonResponse(signInStatus, signInBody)
      }
      if (url.endsWith("/organization-users/me/organizations")) {
        return jsonResponse(200, orgs)
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
  )
  return calls
}

describe("preview session hook", () => {
  beforeEach(() => {
    setAuthToken(null)
    mockSecureStore.sets.length = 0
    mockSecureStore.removes.length = 0
    delete process.env.EXPO_PUBLIC_PREVIEW_SESSION
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.EXPO_PUBLIC_PREVIEW_SESSION
  })

  it('is enabled only when the build flag is exactly "1"', () => {
    delete process.env.EXPO_PUBLIC_PREVIEW_SESSION
    expect(isPreviewSessionEnabled()).toBe(false)
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "true"
    expect(isPreviewSessionEnabled()).toBe(false)
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    expect(isPreviewSessionEnabled()).toBe(true)
  })

  it("flag off: returns null without any network call or token", async () => {
    const calls = stubPreviewFetch()
    await expect(previewSignIn()).resolves.toBeNull()
    expect(calls).toEqual([])
    expect(getAuthToken()).toBeNull()
    expect(mockSecureStore.sets).toEqual([])
  })

  it("flag on: signs in with the preview credentials and returns the session", async () => {
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    const calls = stubPreviewFetch()
    await expect(previewSignIn()).resolves.toEqual({
      userId: USER_ID,
      orgId: ORG_ID,
      accessToken: TOKEN,
    })
    expect(calls).toEqual([
      "http://localhost:3000/api/auth/sign-in",
      "http://localhost:3000/api/organization-users/me/organizations",
    ])
    expect(getAuthToken()).toBe(TOKEN)
    expect(mockSecureStore.sets).toEqual([[SESSION_TOKEN_KEY, TOKEN]])
  })

  it("flag on: a rejected sign-in returns null and leaves no token", async () => {
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    const calls = stubPreviewFetch({
      signInStatus: 401,
      signInBody: {
        success: false,
        code: "AUTH_INVALID_CREDENTIALS",
        message: "Invalid credentials",
        type: "domain",
      },
    })
    await expect(previewSignIn()).resolves.toBeNull()
    expect(calls).toEqual(["http://localhost:3000/api/auth/sign-in"])
    expect(getAuthToken()).toBeNull()
    expect(mockSecureStore.sets).toEqual([])
  })

  it("flag on: a malformed sign-in body returns null and leaves no token", async () => {
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    stubPreviewFetch({ signInBody: { success: true, data: { nope: true } } })
    await expect(previewSignIn()).resolves.toBeNull()
    expect(getAuthToken()).toBeNull()
  })

  it("flag on: no organizations returns null and clears the token", async () => {
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    stubPreviewFetch({
      orgsBody: { success: true, data: { items: [] } },
    })
    await expect(previewSignIn()).resolves.toBeNull()
    expect(getAuthToken()).toBeNull()
    expect(mockSecureStore.removes).toEqual([SESSION_TOKEN_KEY])
  })

  it("concurrent callers share one sign-in", async () => {
    process.env.EXPO_PUBLIC_PREVIEW_SESSION = "1"
    const calls = stubPreviewFetch()
    const [first, second] = await Promise.all([
      previewSignIn(),
      previewSignIn(),
    ])
    expect(first).toEqual({
      userId: USER_ID,
      orgId: ORG_ID,
      accessToken: TOKEN,
    })
    expect(second).toEqual(first)
    expect(calls.filter((url) => url.endsWith("/auth/sign-in"))).toHaveLength(1)
  })
})
