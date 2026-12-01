import { createHash } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { posSales, warehouseLocations, type DB } from "@avuny/db"
import type { CreatePosSale, PosSale } from "@avuny/contracts"
import { createPosSaleEngine, type PosSaleRunResult } from "./pos-sale.engine.js"
import { createPosSalePorts, type PosSaleServices } from "./pos-sale.ports.js"
import { createPosSaleStore } from "./pos-sale.repository.js"
import { ensureCardClearingAccount, ensureWalkInCustomer } from "./pos-sale.setup.js"

const todayIn = (timezone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())

/** Same request, same hash: key order and the idempotency key itself do not matter. */
export function posSaleRequestHash(body: CreatePosSale): string {
  const canonical = {
    customerId: body.customerId ?? null,
    paymentMethod: body.paymentMethod,
    paymentAccountId: body.paymentAccountId ?? null,
    lines: body.lines.map((l) => ({
      itemId: l.itemId, quantity: l.quantity, unitId: l.unitId, locationId: l.locationId,
      unitPrice: l.unitPrice, discountAmount: l.discountAmount, taxRateBps: l.taxRateBps,
    })),
  }
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex")
}

export type PosSaleOutcome =
  | { kind: "COMPLETED"; sale: PosSale }
  | { kind: "RETRYABLE"; sale: PosSale; code: string }
  | { kind: "COMPENSATED"; sale: PosSale; code: string }
  | { kind: "IN_PROGRESS"; sale: PosSale }
  | { kind: "CONFLICT" }
  | { kind: "INVALID"; code: string }

export interface PosSaleServiceDeps {
  db: DB
  services: PosSaleServices
  orgSettings: { get(orgId: string): Promise<{ timezone: string | null } | null> }
}

export function createPosSaleService({ db, services, orgSettings }: PosSaleServiceDeps) {
  const loadDto = async (orgId: string, key: string): Promise<PosSale> => {
    const [r] = await db.select().from(posSales).where(and(eq(posSales.orgId, orgId), eq(posSales.idempotencyKey, key)))
    return {
      id: r!.id,
      idempotencyKey: r!.idempotencyKey,
      status: r!.status,
      customerId: r!.partyId,
      isWalkIn: false,
      salesOrderId: r!.salesOrderId,
      salesDeliveryId: r!.salesDeliveryId,
      salesInvoiceId: r!.salesInvoiceId,
      customerPaymentId: r!.customerPaymentId,
      failedStep: r!.failedStep,
      errorCode: r!.errorCode,
      createdBy: r!.createdBy,
      createdAt: r!.createdAt.toISOString(),
      updatedAt: r!.updatedAt.toISOString(),
    }
  }

  return {
    /** Create a quick sale, or resume the one that already has this idempotency key. */
    async create(actorId: string, orgId: string, body: CreatePosSale): Promise<PosSaleOutcome> {
      const locationIds = [...new Set(body.lines.map((l) => l.locationId))]
      const warehouseByLocation: Record<string, string> = {}
      for (const id of locationIds) {
        const [loc] = await db
          .select({ warehouseId: warehouseLocations.warehouseId })
          .from(warehouseLocations)
          .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, id)))
        if (!loc) return { kind: "INVALID", code: "SALES_ORDER_LOCATION_NOT_FOUND" }
        warehouseByLocation[id] = loc.warehouseId
      }

      const partyId = body.customerId ?? (await ensureWalkInCustomer(db, orgId))
      const paymentAccountId =
        body.paymentMethod === "CARD" ? (await ensureCardClearingAccount(db, orgId)).paymentAccountId : (body.paymentAccountId ?? null)
      const settings = await orgSettings.get(orgId)

      const ports = createPosSalePorts(services, {
        actorId, orgId, partyId, today: todayIn(settings?.timezone ?? "UTC"),
        request: { lines: body.lines, paymentMethod: body.paymentMethod },
        paymentAccountId, warehouseByLocation,
      })
      const engine = createPosSaleEngine(createPosSaleStore({ db, partyId, createdBy: actorId }), ports)
      const run: PosSaleRunResult = await engine.run(orgId, body.idempotencyKey, posSaleRequestHash(body))
      if (run.kind === "CONFLICT") return { kind: "CONFLICT" }
      const sale = await loadDto(orgId, body.idempotencyKey)
      sale.isWalkIn = !body.customerId
      if (run.kind === "COMPLETED") return { kind: "COMPLETED", sale }
      if (run.kind === "IN_PROGRESS") return { kind: "IN_PROGRESS", sale }
      if (run.kind === "RETRYABLE") return { kind: "RETRYABLE", sale, code: run.code }
      return { kind: "COMPENSATED", sale, code: run.code }
    },
  }
}

export type PosSaleService = ReturnType<typeof createPosSaleService>
