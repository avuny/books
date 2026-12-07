import { describe, expect, it } from "vitest"
import type { OrganizationPaymentMethod, PaymentMethodDefinition } from "@avuny/db"
import { PaymentMethodErrorCode as E } from "@avuny/contracts"
import { createPaymentMethodService } from "./payment-method.service.js"
import type { PaymentMethodRepository, PaymentMethodServiceDeps } from "./payment-method.types.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const OTHER_ORG = "22222222-2222-4222-8222-222222222222"
const ACTOR = "user-1"

const orgMethod = (over: Partial<OrganizationPaymentMethod> = {}): OrganizationPaymentMethod =>
  ({
    id: "33333333-3333-4333-8333-333333333333",
    orgId: ORG,
    methodKey: "instapay",
    countryCode: "EG",
    family: "bank_transfer",
    direction: "both",
    channels: ["web", "back_office", "portal"],
    labelEn: "InstaPay",
    labelAr: "إنستا باي",
    referenceRequired: true,
    confirmationPolicy: "manual",
    eligibleAccountKinds: ["bank"],
    legacyMethod: "bank",
    providerKey: "instapay",
    enabled: true,
    isCustom: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  }) as OrganizationPaymentMethod

const definition = (over: Partial<PaymentMethodDefinition> = {}): PaymentMethodDefinition =>
  ({
    id: "44444444-4444-4444-8444-444444444444",
    methodKey: "instapay",
    countryCode: "EG",
    family: "bank_transfer",
    direction: "both",
    channels: ["web", "back_office", "portal"],
    labelEn: "InstaPay",
    labelAr: "إنستا باي",
    referenceRequired: true,
    confirmationPolicy: "manual",
    eligibleAccountKinds: ["bank"],
    legacyMethod: "bank",
    providerKey: "instapay",
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  }) as PaymentMethodDefinition

function setup(opts: { allowed?: boolean; methods?: OrganizationPaymentMethod[]; definitions?: PaymentMethodDefinition[] } = {}) {
  const methods = new Map<string, OrganizationPaymentMethod>(
    (opts.methods ?? []).map((m) => [`${m.orgId}:${m.methodKey}`, m]),
  )
  const definitions = opts.definitions ?? [definition()]
  const audit: unknown[] = []
  const repository = {
    transaction: async (fn: any) => fn({}),
    listDefinitions: async (countryCode?: string | null) =>
      definitions.filter((d) => countryCode === undefined || d.countryCode === countryCode),
    findDefinition: async (countryCode: string | null, methodKey: string) =>
      definitions.find((d) => d.countryCode === countryCode && d.methodKey === methodKey) ?? null,
    listOrgMethods: async (orgId: string) => [...methods.values()].filter((m) => m.orgId === orgId),
    findOrgMethod: async (orgId: string, methodKey: string) =>
      methods.get(`${orgId}:${methodKey}`) ?? null,
    insertOrgMethod: async (orgId: string, values: any) => {
      const key = `${orgId}:${values.methodKey}`
      if (methods.has(key)) return { ok: false, reason: "key_taken" }
      const row = orgMethod({ ...values, orgId, id: `id-${methods.size + 1}` })
      methods.set(key, row)
      return { ok: true, row }
    },
    updateOrgMethod: async (orgId: string, methodKey: string, patch: any) => {
      const key = `${orgId}:${methodKey}`
      const current = methods.get(key)
      if (!current) return null
      const row = { ...current, ...patch }
      methods.set(key, row)
      return row
    },
  } as unknown as PaymentMethodRepository
  const deps: PaymentMethodServiceDeps = {
    repository,
    permissions: { check: async () => opts.allowed ?? true },
    activityLog: { record: async (entry: unknown) => void audit.push(entry) },
  }
  return { service: createPaymentMethodService(deps), audit, methods }
}

describe("payment method service", () => {
  it("refuses catalogue reads without permission", async () => {
    const { service } = setup({ allowed: false })
    expect((await service.listOrgMethods(ACTOR, ORG)).success).toBe(false)
    expect((await service.listDefinitions(ACTOR, ORG, "EG")).success).toBe(false)
  })

  it("enables a pack method as an organisation copy and audits the creation", async () => {
    const { service, audit } = setup()
    const res = await service.enablePackMethod(ACTOR, ORG, { countryCode: "EG", methodKey: "instapay" })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.methodKey).toBe("instapay")
    expect(res.data.isCustom).toBe(false)
    expect(res.data.legacyMethod).toBe("bank")
    expect(audit).toHaveLength(1)
    expect((audit[0] as any).action).toBe("payment_method.created")
  })

  it("refuses to enable the same key twice, and unknown pack methods", async () => {
    const { service } = setup({ methods: [orgMethod()] })
    const dupe = await service.enablePackMethod(ACTOR, ORG, { countryCode: "EG", methodKey: "instapay" })
    expect(dupe.success).toBe(false)
    if (dupe.success) return
    expect(dupe.error).toBe(E.PAYMENT_METHOD_KEY_TAKEN)
    const missing = await service.enablePackMethod(ACTOR, ORG, { countryCode: "EG", methodKey: "nope" })
    expect(missing.success).toBe(false)
    if (missing.success) return
    expect(missing.error).toBe(E.PAYMENT_METHOD_NOT_FOUND)
  })

  it("adds a custom method with manual confirmation as the default policy", async () => {
    const { service } = setup()
    const res = await service.addCustomMethod(ACTOR, ORG, {
      methodKey: "cash_on_delivery",
      family: "cash",
      direction: "in",
      channels: ["web"],
      labelEn: "Cash on delivery",
      labelAr: "الدفع عند الاستلام",
      eligibleAccountKinds: ["cash"],
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.isCustom).toBe(true)
    expect(res.data.confirmationPolicy).toBe("manual")
    expect(res.data.legacyMethod).toBeNull()
  })

  it("audits enable and disable with their own events", async () => {
    const { service, audit } = setup({ methods: [orgMethod()] })
    await service.updateOrgMethod(ACTOR, ORG, "instapay", { enabled: false })
    await service.updateOrgMethod(ACTOR, ORG, "instapay", { enabled: true })
    expect((audit[0] as any).action).toBe("payment_method.disabled")
    expect((audit[1] as any).action).toBe("payment_method.enabled")
  })

  it("scopes reads by organisation", async () => {
    const { service } = setup({ methods: [orgMethod()] })
    expect((await service.getOrgMethod(ACTOR, OTHER_ORG, "instapay")).success).toBe(false)
    const list = await service.listOrgMethods(ACTOR, OTHER_ORG)
    expect(list.success).toBe(true)
    if (list.success) expect(list.data.items).toHaveLength(0)
  })
})

describe("payment method resolver gates (before the F1 account leg)", () => {
  const conn = {} as any

  it("reports an unknown method", async () => {
    const { service } = setup()
    const res = await service.resolveForPayment(
      ORG,
      { methodKey: "nope", movement: "in", channel: "web" },
      conn,
    )
    expect(res).toEqual({ ok: false, error: E.PAYMENT_METHOD_NOT_FOUND, boundaryReason: undefined })
  })

  it("refuses a disabled method, the wrong direction, and the wrong channel", async () => {
    const { service } = setup({
      methods: [
        orgMethod({ methodKey: "off", enabled: false }),
        orgMethod({ methodKey: "out_only", direction: "out" }),
        orgMethod({ methodKey: "web_only", channels: ["web"] }),
      ],
    })
    expect(
      await service.resolveForPayment(ORG, { methodKey: "off", movement: "in", channel: "web" }, conn),
    ).toMatchObject({ ok: false, error: E.PAYMENT_METHOD_DISABLED })
    expect(
      await service.resolveForPayment(ORG, { methodKey: "out_only", movement: "in", channel: "web" }, conn),
    ).toMatchObject({ ok: false, error: E.PAYMENT_METHOD_DIRECTION_UNSUPPORTED })
    expect(
      await service.resolveForPayment(ORG, { methodKey: "web_only", movement: "in", channel: "pos" }, conn),
    ).toMatchObject({ ok: false, error: E.PAYMENT_METHOD_CHANNEL_UNSUPPORTED })
  })

  it("refuses account resolution for a method with no legacy equivalent instead of guessing bank", async () => {
    const { service } = setup({
      methods: [orgMethod({ methodKey: "mobile_wallet", legacyMethod: null, eligibleAccountKinds: ["bank"] })],
    })
    const res = await service.resolveForPayment(
      ORG,
      { methodKey: "mobile_wallet", movement: "in", channel: "web" },
      conn,
    )
    expect(res).toMatchObject({ ok: false, error: E.PAYMENT_METHOD_NO_LEGACY_EQUIVALENT })
  })

  it("still resolves a disabled method for a historical snapshot", async () => {
    const { service } = setup({ methods: [orgMethod({ enabled: false })] })
    const snapshot = await service.resolveMethodSnapshot(ORG, "instapay", conn)
    expect(snapshot?.methodKey).toBe("instapay")
    expect(snapshot?.enabled).toBe(false)
  })
})
