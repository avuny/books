import { describe, expect, it } from "vitest"
import { fakeGatewayFactory } from "./fake-gateway.js"
import { hmacSha256Hex } from "./crypto.js"
import { parseSecrets } from "./gateway-factory.js"

const make = (webhookSecret = "s3cret") =>
  fakeGatewayFactory({
    code: "fake",
    environment: "test",
    config: {},
    secrets: { webhookSecret },
  })

describe("fake gateway", () => {
  it("parses a correctly signed webhook into a provider event", async () => {
    const raw = JSON.stringify({
      eventId: "e1",
      type: "payment_succeeded",
      paymentRef: "p1",
      occurredAt: "2026-11-30T00:00:00.000Z",
    })
    const events = await make().parseWebhook(raw, {
      "x-fake-signature": await hmacSha256Hex("s3cret", raw),
    })
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: "payment_succeeded",
      eventId: "e1",
      providerPaymentRef: "p1",
    })
  })

  it("rejects a wrong or missing signature", async () => {
    const raw = "{}"
    await expect(make().parseWebhook(raw, {})).rejects.toThrow("BAD_SIGNATURE")
    await expect(
      make().parseWebhook(raw, {
        "x-fake-signature": await hmacSha256Hex("other", raw),
      })
    ).rejects.toThrow("BAD_SIGNATURE")
  })

  it("rejects everything when no secret is configured", async () => {
    const raw = "{}"
    await expect(
      make("").parseWebhook(raw, { "x-fake-signature": "00" })
    ).rejects.toThrow("BAD_SIGNATURE")
  })
})

describe("parseSecrets", () => {
  it("accepts a flat string object and refuses anything else", () => {
    expect(parseSecrets('{"a":"b"}')).toEqual({ a: "b" })
    expect(parseSecrets(undefined)).toBeNull()
    expect(parseSecrets("nope")).toBeNull()
    expect(parseSecrets('{"a":1}')).toBeNull()
    expect(parseSecrets("[]")).toBeNull()
  })
})
