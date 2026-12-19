import { describe, it } from "node:test"
import assert from "node:assert/strict"

import { bindingNames, compareBindings, evaluate, fetchBindingNames } from "./check-worker-bindings.mjs"

const settings = {
  success: true,
  result: {
    bindings: [
      { name: "DATABASE_URL", type: "secret_text", text: "postgres://user:pass@host/db" },
      { name: "ENVIRONMENT", type: "plain_text", text: "production" },
      { type: "kv_namespace", namespace_id: "abc" },
    ],
  },
}

const stubFetch = (body, status = 200) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
})

describe("bindingNames", () => {
  it("keeps names for every binding type and drops entries without one", () => {
    assert.deepEqual(bindingNames(settings.result), ["DATABASE_URL", "ENVIRONMENT"])
  })

  it("never returns a binding value", () => {
    const names = bindingNames(settings.result)
    assert.ok(!names.includes("postgres://user:pass@host/db"))
    assert.ok(!names.includes("production"))
  })

  it("treats a payload with no bindings as an empty list", () => {
    assert.deepEqual(bindingNames({}), [])
    assert.deepEqual(bindingNames(null), [])
  })
})

describe("compareBindings", () => {
  it("reports a missing required name and keeps the required order", () => {
    const { missing } = compareBindings(["A", "B", "C"], ["C", "A"])
    assert.deepEqual(missing, ["B"])
  })

  it("reports nothing missing when every required name is present", () => {
    assert.deepEqual(compareBindings(["A"], ["A", "B"]).missing, [])
  })
})

describe("evaluate", () => {
  it("fails and names the missing binding", () => {
    const { ok, missing, lines } = evaluate({ required: ["DATABASE_URL", "OTP_SECRET"], present: ["DATABASE_URL"], worker: "hono-worker-api" })
    assert.equal(ok, false)
    assert.deepEqual(missing, ["OTP_SECRET"])
    assert.ok(lines.some((line) => line === "::error::Worker hono-worker-api is missing required binding OTP_SECRET"))
    assert.ok(lines.some((line) => line.includes("the migrate step would otherwise run first")))
  })

  it("passes when everything is present, and still prints only names", () => {
    const { ok, lines } = evaluate({ required: ["DATABASE_URL"], present: ["DATABASE_URL", "ENVIRONMENT"], worker: "hono-worker-api" })
    assert.equal(ok, true)
    assert.ok(lines.every((line) => !line.includes("postgres://")))
  })
})

describe("fetchBindingNames", () => {
  it("reads the deployed Worker's binding names", async () => {
    const names = await fetchBindingNames({ accountId: "acct", token: "t", fetchImpl: stubFetch(settings) })
    assert.deepEqual(names, ["DATABASE_URL", "ENVIRONMENT"])
  })

  it("throws instead of passing when the Worker cannot be read", async () => {
    await assert.rejects(
      () => fetchBindingNames({ accountId: "acct", token: "t", worker: "missing-worker", fetchImpl: stubFetch({ success: false, errors: [] }, 404) }),
      /cannot read the bindings of Worker missing-worker \(HTTP 404\)/
    )
  })

  it("throws when Cloudflare reports a failure with a 200", async () => {
    await assert.rejects(
      () => fetchBindingNames({ accountId: "acct", token: "t", fetchImpl: stubFetch({ success: false, errors: [{ message: "nope" }] }) }),
      /Cloudflare refused the settings request for Worker hono-worker-api: nope/
    )
  })

  it("throws when the body is not JSON", async () => {
    await assert.rejects(() => fetchBindingNames({ accountId: "acct", token: "t", fetchImpl: stubFetch("<html>") }), /not JSON/)
  })
})
