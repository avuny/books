import { describe, it } from "node:test"
import assert from "node:assert/strict"

import {
  bindingNames,
  bindingTypes,
  committedVars,
  compareBindings,
  evaluate,
  fetchBindings,
} from "./check-worker-bindings.mjs"

const settings = {
  success: true,
  result: {
    bindings: [
      { name: "DATABASE_URL", type: "secret_text", text: "postgres://user:pass@host/db" },
      { name: "ENVIRONMENT", type: "plain_text", text: "production" },
      { name: "DATA_EXCHANGE_ADVANCE", type: "queue" },
      { type: "kv_namespace", namespace_id: "abc" },
    ],
  },
}

const stubFetch = (body, status = 200) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
})

describe("bindingTypes", () => {
  it("keeps names and types for every binding and drops entries without a name", () => {
    assert.deepEqual(bindingTypes(settings.result), [
      { name: "DATABASE_URL", type: "secret_text" },
      { name: "ENVIRONMENT", type: "plain_text" },
      { name: "DATA_EXCHANGE_ADVANCE", type: "queue" },
    ])
  })

  it("never returns a binding value", () => {
    const flat = JSON.stringify(bindingTypes(settings.result))
    assert.ok(!flat.includes("postgres://user:pass@host/db"))
    assert.ok(!flat.includes("production"))
  })

  it("treats a payload with no bindings as an empty list", () => {
    assert.deepEqual(bindingTypes({}), [])
    assert.deepEqual(bindingTypes(null), [])
  })
})

describe("bindingNames", () => {
  it("is the names of bindingTypes", () => {
    assert.deepEqual(bindingNames(settings.result), ["DATABASE_URL", "ENVIRONMENT", "DATA_EXCHANGE_ADVANCE"])
  })
})

describe("committedVars", () => {
  it("reads the vars block of the real wrangler file", () => {
    const vars = committedVars("apps/server/wrangler.jsonc")
    assert.ok(vars.includes("ENVIRONMENT"))
    assert.ok(vars.includes("WEB_APP_URL"))
    // secrets live outside the committed block
    assert.ok(!vars.includes("DATABASE_URL"))
  })
})

describe("compareBindings — the plain-var rule (#1566 §3)", () => {
  it("counts a secret_text binding as present", () => {
    const { missing, present } = compareBindings({
      required: ["DATABASE_URL"],
      bindings: [{ name: "DATABASE_URL", type: "secret_text" }],
      committedVars: [],
    })
    assert.deepEqual(missing, [])
    assert.deepEqual(present, [{ name: "DATABASE_URL", type: "secret_text", source: "secret" }])
  })

  it("counts a plain var that is in the committed vars block as present", () => {
    const { missing, present } = compareBindings({
      required: ["WEB_APP_URL"],
      bindings: [{ name: "WEB_APP_URL", type: "plain_text" }],
      committedVars: ["WEB_APP_URL"],
    })
    assert.deepEqual(missing, [])
    assert.equal(present[0]?.source, "committed vars block")
  })

  it("treats a dashboard-only plain var as MISSING, because the deploy wipes it", () => {
    const { missing, present } = compareBindings({
      required: ["EMAIL_FROM"],
      bindings: [{ name: "EMAIL_FROM", type: "plain_text" }],
      committedVars: ["WEB_APP_URL"],
    })
    assert.deepEqual(present, [])
    assert.equal(missing.length, 1)
    assert.equal(missing[0]?.name, "EMAIL_FROM")
    assert.match(missing[0]?.reason ?? "", /dashboard-only plain_text/)
  })

  it("treats a name absent from the Worker as missing", () => {
    const { missing } = compareBindings({ required: ["OTP_SECRET"], bindings: [], committedVars: [] })
    assert.equal(missing[0]?.reason, "not on the Worker")
  })

  it("treats a non-environment binding as missing rather than present", () => {
    const { missing } = compareBindings({
      required: ["DATA_EXCHANGE_ADVANCE"],
      bindings: [{ name: "DATA_EXCHANGE_ADVANCE", type: "queue" }],
      committedVars: [],
    })
    assert.match(missing[0]?.reason ?? "", /bound as queue/)
  })
})

describe("evaluate", () => {
  it("fails, names the missing binding and says why", () => {
    const { ok, missing, lines } = evaluate({
      required: ["DATABASE_URL", "EMAIL_FROM"],
      bindings: [
        { name: "DATABASE_URL", type: "secret_text" },
        { name: "EMAIL_FROM", type: "plain_text" },
      ],
      committedVars: [],
      worker: "hono-worker-api",
    })
    assert.equal(ok, false)
    assert.deepEqual(missing.map((m) => m.name), ["EMAIL_FROM"])
    assert.ok(
      lines.some((line) => line.startsWith("::error::Worker hono-worker-api is missing required binding EMAIL_FROM (dashboard-only plain_text"))
    )
    assert.ok(lines.some((line) => line.includes("the migrate step would otherwise run first")))
  })

  it("prints each required name with its type, and passes when everything survives the deploy", () => {
    const { ok, lines } = evaluate({
      required: ["DATABASE_URL", "WEB_APP_URL"],
      bindings: [
        { name: "DATABASE_URL", type: "secret_text" },
        { name: "WEB_APP_URL", type: "plain_text" },
      ],
      committedVars: ["WEB_APP_URL"],
      worker: "hono-worker-api",
    })
    assert.equal(ok, true)
    assert.ok(lines.some((line) => line.includes("ok      DATABASE_URL (secret_text, secret)")))
    assert.ok(lines.some((line) => line.includes("ok      WEB_APP_URL (plain_text, committed vars block)")))
    assert.ok(lines.every((line) => !line.includes("postgres://")))
  })
})

describe("fetchBindings", () => {
  it("reads the deployed Worker's binding names and types", async () => {
    const bindings = await fetchBindings({ accountId: "acct", token: "t", fetchImpl: stubFetch(settings) })
    assert.deepEqual(bindings.map((b) => b.name), ["DATABASE_URL", "ENVIRONMENT", "DATA_EXCHANGE_ADVANCE"])
  })

  it("throws instead of passing when the Worker cannot be read", async () => {
    await assert.rejects(
      () => fetchBindings({ accountId: "acct", token: "t", worker: "missing-worker", fetchImpl: stubFetch({ success: false, errors: [] }, 404) }),
      /cannot read the bindings of Worker missing-worker \(HTTP 404\)/
    )
  })

  it("throws when Cloudflare reports a failure with a 200", async () => {
    await assert.rejects(
      () => fetchBindings({ accountId: "acct", token: "t", fetchImpl: stubFetch({ success: false, errors: [{ message: "nope" }] }) }),
      /Cloudflare refused the settings request for Worker hono-worker-api: nope/
    )
  })

  it("throws when the body is not JSON", async () => {
    await assert.rejects(() => fetchBindings({ accountId: "acct", token: "t", fetchImpl: stubFetch("<html>") }), /not JSON/)
  })
})
