import { describe, expect, it } from "vitest"

import {
  createDbClient,
  DB_FETCH_TIMEOUT_MS_DEFAULT,
  DB_REQUEST_DEADLINE_MS_DEFAULT,
  dbRequestDeadlineMs,
  fetchTimeoutMs,
  isConnectionLevelFailure,
  currentDbRequestBudgetMs,
  perCallCeilingMs,
  remainingDbBudgetMs,
  runWithDbRequestDeadline,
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
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason)
        )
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

    await withBoundedFetch(10_000, base)("https://db.example/sql", {
      signal: controller.signal,
    })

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

    await withBoundedFetch(20, base)("https://db.example/sql", {
      signal: controller.signal,
    })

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
    // #2220 leaves this number alone. Its first draft lowered it globally; two reviewers refused
    // that, correctly - the ceiling is global, the statement tail was never measured, and a cap
    // under a legitimately slow report is a 500 found by a customer. The sign-in's bound is the
    // per-request budget, which only a request that opts into it feels.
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
      return calls === 1
        ? Promise.reject(dropped())
        : Promise.resolve("the user row")
    }

    await expect(
      retryOnceOnConnectionFailure(read, { readOnly: true })
    ).resolves.toBe("the user row")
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

    await expect(
      retryOnceOnConnectionFailure(write, { idempotent: true })
    ).resolves.toBe("landed")
    expect(calls).toBe(2)
  })

  it("never retries a genuine query error", async () => {
    let calls = 0
    const read = () => {
      calls += 1
      return Promise.reject(
        Object.assign(new Error('relation "users" does not exist'), {
          code: "42P01",
        })
      )
    }

    await expect(
      retryOnceOnConnectionFailure(read, { readOnly: true })
    ).rejects.toThrow('relation "users" does not exist')
    expect(calls).toBe(1)
  })

  it("retries at most once, so a second dropped connection reaches the caller", async () => {
    let calls = 0
    const read = () => {
      calls += 1
      return Promise.reject(dropped())
    }

    await expect(
      retryOnceOnConnectionFailure(read, { readOnly: true })
    ).rejects.toThrow("server shutting down")
    expect(calls).toBe(2)
  })

  it("retries the driver's real stall shape, which carries no SQLSTATE at all (#2223)", async () => {
    // Measured against the locked driver, not guessed: `@neondatabase/serverless` 0.10.4 with
    // `withBoundedFetch(300, fetch)` pointed at a socket that accepts and never answers rejects with
    // a `NeonDbError` whose `code` is undefined and whose `sourceError` is the `TimeoutError` our own
    // deadline raised - `cause` is not used. A SQLSTATE-only predicate called that "not a dropped
    // connection" and never retried it, so the retry was inert for exactly the stall #2220 recorded.
    const driverStall = () =>
      Object.assign(
        new Error(
          "Error connecting to database: The operation was aborted due to timeout"
        ),
        {
          name: "NeonDbError",
          sourceError: new DOMException(
            "The operation was aborted due to timeout",
            "TimeoutError"
          ),
        }
      )

    expect(isConnectionLevelFailure(driverStall())).toBe(true)

    let calls = 0
    const write = () => {
      calls += 1
      return calls === 1
        ? Promise.reject(driverStall())
        : Promise.resolve("landed")
    }

    await expect(
      retryOnceOnConnectionFailure(write, { idempotent: true })
    ).resolves.toBe("landed")
    expect(calls).toBe(2)

    // ...and a failure that is neither a timeout nor a connection SQLSTATE still is not retried.
    expect(
      isConnectionLevelFailure(
        Object.assign(new Error("bad query"), { name: "NeonDbError" })
      )
    ).toBe(false)
  })

  it("names only connection-level failures as such", () => {
    expect(isConnectionLevelFailure(dropped())).toBe(true)
    expect(
      isConnectionLevelFailure(
        Object.assign(new Error("dup"), { code: "23505" })
      )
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

describe("the request budget (#2220)", () => {
  it("bounds the whole request, not just one call", async () => {
    const hung: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason)
        )
      })
    // A per-call ceiling far above the budget: the budget is what must cut this off.
    const bounded = withBoundedFetch(
      () => Math.min(10_000, remainingDbBudgetMs() ?? 10_000),
      hung
    )

    const started = Date.now()
    await expect(
      runWithDbRequestDeadline(
        async () => bounded("https://db.example/sql"),
        40
      )
    ).rejects.toThrow()
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  it("reports what is left inside a request and nothing outside one", async () => {
    expect(remainingDbBudgetMs()).toBeUndefined()
    await runWithDbRequestDeadline(async () => {
      expect(remainingDbBudgetMs()).toBeGreaterThan(0)
    }, 5_000)
    expect(remainingDbBudgetMs()).toBeUndefined()
  })

  it("defaults to a whole-request bound, and clamps what it is given", () => {
    expect(DB_REQUEST_DEADLINE_MS_DEFAULT).toBe(8_000)
    expect(dbRequestDeadlineMs()).toBe(DB_REQUEST_DEADLINE_MS_DEFAULT)
    expect(dbRequestDeadlineMs("not-a-number")).toBe(
      DB_REQUEST_DEADLINE_MS_DEFAULT
    )
    expect(dbRequestDeadlineMs("10")).toBe(1_000)
    expect(dbRequestDeadlineMs("600000")).toBe(20_000)
  })
})

describe("how the ceiling and the budget compose (#2220)", () => {
  // The defect this pins: a retry only ever follows a call that ran to its ceiling, so if the
  // ceiling can exceed half the budget, a stall leaves the retry less than a full ceiling and the
  // retry - the whole point of the change - gets cut short by the bound that exists to enable it.
  it("leaves a full ceiling's worth of budget for the one retry", () => {
    const budget = 8_000
    const ceiling = 10_000
    const first = perCallCeilingMs(ceiling, budget, budget)
    expect(first).toBe(4_000) // capped at half the budget

    // After that stall, the retry starts with 4 000 left and is still allowed its full ceiling.
    const afterStall = budget - first
    expect(perCallCeilingMs(ceiling, afterStall, budget)).toBe(4_000)
  })

  it("respects a ceiling already below half the budget", () => {
    expect(perCallCeilingMs(2_500, 8_000, 8_000)).toBe(2_500)
  })

  it("never lets a call run past what is left", () => {
    expect(perCallCeilingMs(4_000, 900, 8_000)).toBe(900)
    expect(perCallCeilingMs(4_000, 0, 8_000)).toBe(1)
  })

  it("is the plain per-call ceiling outside a request", () => {
    expect(perCallCeilingMs(4_000, undefined, undefined)).toBe(4_000)
  })

  it("holds the invariant that matters: the request stays under the platform cut-off", () => {
    // 13 011 ms is the wall time the slowest production failure was cut at (#2220). The budget must
    // sit under it with margin, and the effective per-call deadline inside a request is half the
    // budget whatever the global ceiling says.
    expect(DB_REQUEST_DEADLINE_MS_DEFAULT).toBeLessThan(13_011)
    expect(
      perCallCeilingMs(
        DB_FETCH_TIMEOUT_MS_DEFAULT,
        DB_REQUEST_DEADLINE_MS_DEFAULT,
        DB_REQUEST_DEADLINE_MS_DEFAULT
      )
    ).toBe(DB_REQUEST_DEADLINE_MS_DEFAULT / 2)
  })

  it("cuts a call at the budget's own ceiling, not at the per-call setting", async () => {
    // Behavioural, not arithmetic: a hung fetch is cut at half a 120 ms budget, and the retry that
    // follows is cut at the same ceiling rather than at whatever scraps were left.
    const seen: number[] = []
    const hung: typeof fetch = (_input, init) => {
      const started = Date.now()
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          seen.push(Date.now() - started)
          reject(
            new Error(
              "Error connecting to database: The operation was aborted due to timeout"
            )
          )
        })
      })
    }
    const bounded = withBoundedFetch(
      () =>
        perCallCeilingMs(
          10_000,
          remainingDbBudgetMs(),
          currentDbRequestBudgetMs()
        ),
      hung
    )

    await expect(
      runWithDbRequestDeadline(() => bounded("https://db.example/sql"), 120)
    ).rejects.toThrow("Error connecting to database")

    // One attempt, cut at half the budget: the request cannot spend its whole budget on one call.
    expect(seen).toHaveLength(1)
    expect(seen[0]).toBeGreaterThanOrEqual(40)
    expect(seen[0]).toBeLessThan(110)
  })
})
