import { describe, expect, it } from "vitest"
import { buildGatewayFactories } from "./gateway-registry.js"

describe("gateway registry", () => {
  it("never registers the fake gateway outside tests", () => {
    for (const env of [{}, { NODE_ENV: "production" }, { NODE_ENV: "live" }]) {
      const factories = buildGatewayFactories(env)
      expect(factories.fake).toBeUndefined()
      expect(Object.keys(factories).sort()).toEqual(["paymob", "stripe"])
    }
  })

  it("registers the fake gateway in tests only", () => {
    const factories = buildGatewayFactories({ NODE_ENV: "test" })
    expect(typeof factories.fake).toBe("function")
    expect(typeof factories.paymob).toBe("function")
    expect(typeof factories.stripe).toBe("function")
  })
})
