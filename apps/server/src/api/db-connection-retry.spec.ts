import { describe, expect, it } from "vitest"

import {
  createDbClient,
  DB_FETCH_TIMEOUT_MS_DEFAULT,
  fetchTimeoutMs,
  isConnectionLevelFailure,
  LOCAL_NEON_PROXY_PORT_DEFAULT,
  localNeonProxyPort,
  retryOnceOnConnectionFailure,
  withBoundedFetch,
} from "@avuny/db"

/**
 * #1734, both halves.
 *
 * The bound: no round trip may wait forever. The retry: once, on a connection-level failure, and
 * only where the caller declares the operation read-only or idempotent - a SQLSTATE alone does not
 * prove the statement never ran, and a retry that can duplicate a write is worse than a slow
 * sign-in, so an undeclared operation and a genuine query error are never retried.
 */

describe("the bounded fetch", () => {
  it("gives every call a deadline, so a hung connect cannot burn the whole request", async () => {
    // A base fetch that never answers on its own and only settles when the signal aborts.
    const hung: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))
      })
    const bounded = withBoundedFetch(20, hung)

    const started = Date.now()
    await expect(bounded("https://db.example/sql")).rejects.toThrow()
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  it("still honours the caller's own abort when one is passed", async () => {
    const seen: (AbortSignal | null | undefined)[] = []
    const base: typeof fetch = (_input, init) => {
      seen.push(init?.signal)
      return Promise.resolve(new Response("{}"))
    }
    const controller = new AbortController()

    await withBoundedFetch(10_000, base)("https://db.example/sql", { signal: controller.signal })

    // The signal handed to the transport must carry the caller's cancellation, not replace it.
    const signal = seen[0]
    expect(signal).toBeDefined()
    expect(signal?.aborted).toBe(false)
    controller.abort()
    expect(signal?.aborted).toBe(true)
  })

  it("keeps the deadline when a caller signal is present, rather than dropping it", async () => {
    const seen: (AbortSignal | null | undefined)[] = []
    const base: typeof fetch = (_input, init) => {
      seen.push(init?.signal)
      return Promise.resolve(new Response("{}"))
    }
    const controller = new AbortController()

    await withBoundedFetch(20, base)("https://db.example/sql", { signal: controller.signal })

    // Neither side aborted yet, and the composed signal must still time out on its own.
    const signal = seen[0]
    expect(signal?.aborted).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(signal?.aborted).toBe(true)
    expect(controller.signal.aborted).toBe(false)
  })
})

describe("the timeout value", () => {
  it("defaults to a bound well above a slow but working query", () => {
    expect(DB_FETCH_TIMEOUT_MS_DEFAULT).toBe(10_000)
    expect(fetchTimeoutMs()).toBe(DB_FETCH_TIMEOUT_MS_DEFAULT)
  })
})

describe("the client that gets built", () => {
  it("still builds a client with its transaction runner", () => {
    const db = createDbClient("postgres://user:pass@db.example.invalid/app")

    expect(typeof db.transaction).toBe("function")
  })
})


describe("the one connection-level retry", () => {
  const dropped = () =>
    Object.assign(new Error("server shutting down"), { code: "08P01" })

  it("succeeds on the retry when a declared read-only operation loses its connection", async () => {
    let calls = 0
    const read = () => {
      calls += 1
      return calls === 1 ? Promise.reject(dropped()) : Promise.resolve("the user row")
    }

    await expect(retryOnceOnConnectionFailure(read, { readOnly: true })).resolves.toBe(
      "the user row"
    )
    expect(calls).toBe(2)
  })

  it("retries a declared idempotent operation, including a wrapped connection failure", async () => {
    let calls = 0
    const write = () => {
      calls += 1
      return calls === 1
        ? Promise.reject(new Error("fetch failed", { cause: dropped() }))
        : Promise.resolve("landed")
    }

    await expect(retryOnceOnConnectionFailure(write, { idempotent: true })).resolves.toBe(
      "landed"
    )
    expect(calls).toBe(2)
  })

  it("never retries a genuine query error", async () => {
    let calls = 0
    const read = () => {
      calls += 1
      return Promise.reject(
        Object.assign(new Error('relation "users" does not exist'), { code: "42P01" })
      )
    }

    await expect(retryOnceOnConnectionFailure(read, { readOnly: true })).rejects.toThrow(
      'relation "users" does not exist'
    )
    expect(calls).toBe(1)
  })

  it("retries at most once, so a second dropped connection reaches the caller", async () => {
    let calls = 0
    const read = () => {
      calls += 1
      return Promise.reject(dropped())
    }

    await expect(retryOnceOnConnectionFailure(read, { readOnly: true })).rejects.toThrow(
      "server shutting down"
    )
    expect(calls).toBe(2)
  })

  it("names only connection-level failures as such", () => {
    expect(isConnectionLevelFailure(dropped())).toBe(true)
    expect(
      isConnectionLevelFailure(Object.assign(new Error("dup"), { code: "23505" }))
    ).toBe(false)
    expect(isConnectionLevelFailure(new Error("plain"))).toBe(false)
    expect(isConnectionLevelFailure(undefined)).toBe(false)
  })
})

describe("the local Neon proxy port (#1437)", () => {
  it("defaults to 4444, so the existing single-database setup is unchanged", () => {
    expect(LOCAL_NEON_PROXY_PORT_DEFAULT).toBe(4444)
    expect(localNeonProxyPort()).toBe(4444)
    expect(localNeonProxyPort(undefined)).toBe(4444)
    expect(localNeonProxyPort("")).toBe(4444)
  })

  it("honours LOCAL_NEON_PROXY_PORT, so a second local database is reachable", () => {
    expect(localNeonProxyPort("4445")).toBe(4445)
  })

  it("falls through to the default on an invalid value instead of breaking the client", () => {
    expect(localNeonProxyPort("not-a-port")).toBe(4444)
    expect(localNeonProxyPort("70000")).toBe(4444)
    expect(localNeonProxyPort("0")).toBe(4444)
    expect(localNeonProxyPort("4445.5")).toBe(4444)
  })
})
