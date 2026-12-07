import { beforeAll, describe, expect, it } from "vitest"
import { sql } from "drizzle-orm"
import {
  accounts,
  organizationPaymentMethods,
  paymentAccounts,
  paymentMethodDefinitions,
} from "@avuny/db"
import { ACCOUNTING_PAYMENT_METHODS, PAYMENT_METHOD_PACKS } from "@avuny/contracts"

import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization } from "../../test-support/index.js"
import { getAccountingService } from "../accounting/deps.js"
import { createPaymentMethodRepository } from "./payment-method.repository.js"
import { createPaymentMethodService } from "./payment-method.service.js"

/**
 * Gate F2 (issue #670, Treasury TEST-PLAN AC7/AC8): the catalogue and the resolver
 * serve every source domain from the same organisation rows, and a brand-new
 * country method becomes resolvable as pure data — no migration, no code change,
 * and the legacy method enums untouched (plan amendment on #670).
 */
describe("payment method catalogue and resolver (integration)", { timeout: 120_000 }, () => {
  let orgId: string
  let actorId: string
  let cashLedger: string
  let bankLedger: string
  let clearingLedger: string

  const service = createPaymentMethodService({
    repository: createPaymentMethodRepository({ db }),
    permissions: { check: async () => true },
    activityLog: { record: async () => undefined },
  })

  const enableFromDefinitions = async (countryCode: string | null) => {
    const defs = await db
      .select()
      .from(paymentMethodDefinitions)
      .where(
        countryCode === null
          ? sql`${paymentMethodDefinitions.countryCode} is null`
          : sql`${paymentMethodDefinitions.countryCode} = ${countryCode}`,
      )
    for (const d of defs) {
      await db.insert(organizationPaymentMethods).values({
        orgId,
        methodKey: d.methodKey,
        // Keys the generic pack already enabled stay as the org's single row per key.
        countryCode: d.countryCode,
        family: d.family,
        direction: d.direction,
        channels: d.channels,
        labelEn: d.labelEn,
        labelAr: d.labelAr,
        referenceRequired: d.referenceRequired,
        confirmationPolicy: d.confirmationPolicy,
        eligibleAccountKinds: d.eligibleAccountKinds,
        legacyMethod: d.legacyMethod,
        providerKey: d.providerKey,
        enabled: true,
        isCustom: false,
      }).onConflictDoNothing()
    }
  }

  beforeAll(async () => {
    const t = await createTestApp()
    const { org, owner } = await createUserWithOrganization(t.app)
    orgId = org.id
    actorId = owner.id
    const r = await db.transaction((tx) => getAccountingService().initializeChartOfAccounts(orgId, tx))
    if (!r.success) throw new Error("chart")

    // Pack definitions as data, exactly as the seed writes them.
    for (const pack of PAYMENT_METHOD_PACKS) {
      for (const m of pack.methods) {
        await db.insert(paymentMethodDefinitions).values({
          methodKey: m.methodKey,
          countryCode: pack.countryCode,
          family: m.family,
          direction: m.direction,
          channels: [...m.channels],
          labelEn: m.labelEn,
          labelAr: m.labelAr,
          referenceRequired: m.referenceRequired,
          confirmationPolicy: m.confirmationPolicy,
          eligibleAccountKinds: [...m.eligibleAccountKinds],
          legacyMethod: m.legacyMethod,
          providerKey: m.providerKey,
        })
      }
    }
    await enableFromDefinitions(null) // generic pack
    await enableFromDefinitions("EG") // Egypt pack (same keys refresh the same org rows' country)

    const mk = async (code: string) =>
      (
        await db
          .insert(accounts)
          .values({ orgId, code, name: `Ledger ${code}`, type: "ASSET", normalBalance: "DEBIT" })
          .returning()
      )[0]!
    const cash = await mk("1191")
    const bank = await mk("1192")
    const clearing = await mk("1193")
    cashLedger = cash.id
    bankLedger = bank.id
    clearingLedger = clearing.id
    await db.insert(paymentAccounts).values([
      { orgId, accountId: cash.id, kind: "cash" },
      { orgId, accountId: bank.id, kind: "bank", isDefaultReceipt: true, isDefaultPayment: true },
      { orgId, accountId: clearing.id, kind: "clearing" },
    ])
  })

  it("resolves the same catalogue method from a receipt context and a payment context", async () => {
    const receipt = await service.resolveForPayment(orgId, {
      methodKey: "instapay",
      movement: "in",
      channel: "web",
    })
    expect(receipt.ok).toBe(true)
    if (!receipt.ok) return
    expect(receipt.legacyMethod).toBe("bank")
    expect(receipt.account?.accountId).toBe(bankLedger)
    expect(receipt.account?.source).toBe("default")

    const payment = await service.resolveForPayment(orgId, {
      methodKey: "instapay",
      movement: "out",
      channel: "portal",
    })
    expect(payment.ok).toBe(true)
    if (!payment.ok) return
    expect(payment.account?.accountId).toBe(bankLedger)
  })

  it("validates an explicit account through the F1 boundary and rejects the wrong kind", async () => {
    const okExplicit = await service.resolveForPayment(orgId, {
      methodKey: "instapay",
      movement: "in",
      channel: "web",
      accountId: bankLedger,
    })
    expect(okExplicit.ok).toBe(true)
    if (okExplicit.ok) {
      expect(okExplicit.account?.source).toBe("explicit")
      expect(okExplicit.account?.kind).toBe("bank")
    }

    const cashForBankRail = await service.resolveForPayment(orgId, {
      methodKey: "bank_transfer",
      movement: "in",
      channel: "web",
      accountId: cashLedger,
    })
    expect(cashForBankRail).toMatchObject({
      ok: false,
      error: "PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE",
      boundaryReason: "kind_mismatch",
    })

    const bankForCash = await service.resolveForPayment(orgId, {
      methodKey: "cash",
      movement: "in",
      channel: "pos",
      accountId: bankLedger,
    })
    expect(bankForCash).toMatchObject({
      ok: false,
      error: "PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE",
      boundaryReason: "kind_mismatch",
    })

    const okCash = await service.resolveForPayment(orgId, {
      methodKey: "cash",
      movement: "in",
      channel: "pos",
      accountId: cashLedger,
    })
    expect(okCash.ok).toBe(true)
    if (okCash.ok) expect(okCash.legacyMethod).toBe("cash")
  })

  it("settles a card terminal receipt into clearing, and lets the method's own eligible kinds narrow the boundary", async () => {
    const viaClearing = await service.resolveForPayment(orgId, {
      methodKey: "card_terminal",
      movement: "in",
      channel: "pos",
      accountId: clearingLedger,
      settlementChannel: "card_clearing",
    })
    expect(viaClearing.ok).toBe(true)
    if (viaClearing.ok) expect(viaClearing.account?.kind).toBe("clearing")

    // bank_transfer configures eligible kinds [bank] only: the F1 boundary would
    // accept a clearing account for a bank method on the card-clearing channel,
    // but the catalogue method's own configuration refuses it.
    const narrowed = await service.resolveForPayment(orgId, {
      methodKey: "bank_transfer",
      movement: "in",
      channel: "web",
      accountId: clearingLedger,
      settlementChannel: "card_clearing",
    })
    expect(narrowed).toMatchObject({
      ok: false,
      error: "PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE",
    })
  })

  it("refuses methods with no legacy equivalent for the legacy account leg, never guessing bank", async () => {
    for (const methodKey of ["mobile_wallet", "fawry_reference"]) {
      const res = await service.resolveForPayment(orgId, {
        methodKey,
        movement: "in",
        channel: "web",
      })
      expect(res).toMatchObject({ ok: false, error: "PAYMENT_METHOD_NO_LEGACY_EQUIVALENT" })
    }
  })

  it("GATE: a synthetic third-country method resolves as pure data, with no code or schema change", async () => {
    // A country that ships in no pack and no code path: two rows are the whole change.
    await db.insert(paymentMethodDefinitions).values({
      methodKey: "mada_pay",
      countryCode: "SA",
      family: "card",
      direction: "in",
      channels: ["pos", "web"],
      labelEn: "mada Pay",
      labelAr: "مدى باي",
      referenceRequired: false,
      confirmationPolicy: "provider",
      eligibleAccountKinds: ["clearing", "bank"],
      legacyMethod: "bank",
      providerKey: "mada",
    })
    await db.insert(organizationPaymentMethods).values({
      orgId,
      methodKey: "mada_pay",
      countryCode: "SA",
      family: "card",
      direction: "in",
      channels: ["pos", "web"],
      labelEn: "mada Pay",
      labelAr: "مدى باي",
      referenceRequired: false,
      confirmationPolicy: "provider",
      eligibleAccountKinds: ["clearing", "bank"],
      legacyMethod: "bank",
      providerKey: "mada",
      enabled: true,
      isCustom: false,
    })

    const fromPos = await service.resolveForPayment(orgId, {
      methodKey: "mada_pay",
      movement: "in",
      channel: "pos",
    })
    expect(fromPos.ok).toBe(true)
    if (fromPos.ok) {
      expect(fromPos.legacyMethod).toBe("bank")
      expect(fromPos.account?.accountId).toBe(bankLedger)
    }
    const fromWeb = await service.resolveForPayment(orgId, {
      methodKey: "mada_pay",
      movement: "in",
      channel: "web",
      accountId: bankLedger,
    })
    expect(fromWeb.ok).toBe(true)
  })

  it("keeps a disabled method resolvable for historical snapshots (AC8)", async () => {
    await service.updateOrgMethod(actorId, orgId, "cheque", { enabled: false })
    const forNewUse = await service.resolveForPayment(orgId, {
      methodKey: "cheque",
      movement: "in",
      channel: "portal",
    })
    expect(forNewUse).toMatchObject({ ok: false, error: "PAYMENT_METHOD_DISABLED" })

    const snapshot = await service.resolveMethodSnapshot(orgId, "cheque")
    expect(snapshot?.methodKey).toBe("cheque")
    expect(snapshot?.enabled).toBe(false)
    expect(snapshot?.labelEn).toBe("Cheque")
  })

  it("ENUM GUARD: the legacy method enums and the contracts list stay exactly cash/bank", async () => {
    const result = await db.execute<{ typname: string; enumlabel: string }>(sql`
      select t.typname as typname, e.enumlabel as enumlabel
      from pg_type t
      join pg_enum e on e.enumtypid = t.oid
      where t.typname in ('customer_payment_method', 'vendor_payment_method')
      order by t.typname, e.enumsortorder
    `)
    const rows = Array.isArray(result) ? result : result.rows
    const byType = new Map<string, string[]>()
    for (const row of rows) {
      byType.set(row.typname, [...(byType.get(row.typname) ?? []), row.enumlabel])
    }
    // If anyone widens either enum to make a catalogue method fit, this fails.
    expect(byType.get("customer_payment_method")).toEqual(["cash", "bank"])
    expect(byType.get("vendor_payment_method")).toEqual(["cash", "bank"])
    expect(ACCOUNTING_PAYMENT_METHODS).toEqual(["cash", "bank"])
  })

  it("keeps the legacy stable keys: seeded cash and bank_transfer project to cash and bank", async () => {
    const defs = await db
      .select()
      .from(paymentMethodDefinitions)
      .where(sql`${paymentMethodDefinitions.countryCode} is null`)
    const byKey = new Map(defs.map((d) => [d.methodKey, d]))
    expect(byKey.get("cash")?.legacyMethod).toBe("cash")
    expect(byKey.get("bank_transfer")?.legacyMethod).toBe("bank")
  })
})
