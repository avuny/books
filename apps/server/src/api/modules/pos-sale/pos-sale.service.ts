import { createHash } from "node:crypto"
import { and, desc, eq, inArray, or } from "drizzle-orm"
import {
  items,
  itemUnitPrices,
  organizations,
  parties,
  posSales,
  salesInvoices,
  salesOrders,
  unitCollectionUnits,
  unitConversions,
  warehouseLocations,
  type DB,
} from "@avuny/db"
import {
  RoleErrorCode,
  computeLineAmounts,
  sumLineAmounts,
  type CreatePosSale,
  type EffectivePermissions,
  type PosSale,
  type PosSaleList,
  type PosSaleReceipt,
  type PosSaleResolvedRequest,
  type PosSaleStatus,
  type PosSaleTaxStatus,
} from "@avuny/contracts"
import { cancelDecision } from "./pos-sale.cancel.rules.js"
import {
  createPosSaleEngine,
  type PosSaleRunResult,
} from "./pos-sale.engine.js"
import { resolvePosTax } from "./pos-sale.tax.js"
import { posSaleTaxStatus } from "./pos-sale.tax-status.js"
import { createPosSalePorts, type PosSaleServices } from "./pos-sale.ports.js"
import { missingPosSalePermissions } from "./pos-sale.preflight.js"
import { createPosSaleStore } from "./pos-sale.repository.js"
import {
  ensureCardClearingAccount,
  ensureWalkInCustomer,
} from "./pos-sale.setup.js"
import {
  currencyDigits,
  globalUnitFactor,
  pricePosLine,
  type PosPricingContext,
  type PosPricingItem,
} from "./pos-sale.pricing.js"

const todayIn = (timezone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())

/**
 * Same request, same hash: key order and the idempotency key itself do not matter. The hash covers
 * the server-resolved transaction values (owner decision #801, decision 6), so callers pass the body
 * after price resolution, not the raw client body.
 */
export function posSaleRequestHash(body: CreatePosSale): string {
  const canonical = {
    customerId: body.customerId ?? null,
    paymentMethod: body.paymentMethod,
    paymentAccountId: body.paymentAccountId ?? null,
    lines: body.lines.map((l) => ({
      itemId: l.itemId,
      quantity: l.quantity,
      unitId: l.unitId,
      locationId: l.locationId,
      unitPrice: l.unitPrice,
      discountAmount: l.discountAmount,
      taxRateBps: l.taxRateBps,
    })),
  }
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex")
}

/** Load everything the price authority needs for one sale, org-scoped. */
async function loadPricingContext(
  db: DB,
  orgId: string,
  lines: CreatePosSale["lines"],
  currency: string | null
): Promise<PosPricingContext> {
  const itemIds = [...new Set(lines.map((l) => l.itemId))]
  const itemRows = await db
    .select({
      id: items.id,
      sellingPrice: items.sellingPrice,
      baseUnitId: items.baseUnitId,
      unitCollectionId: items.unitCollectionId,
      unitMode: items.unitMode,
    })
    .from(items)
    .where(and(eq(items.orgId, orgId), inArray(items.id, itemIds)))
  const itemsById = new Map<string, PosPricingItem>(
    itemRows.map((r) => [r.id, r])
  )
  const nonBaseUnitIds = [
    ...new Set(
      lines
        .filter((l) => itemsById.get(l.itemId)?.baseUnitId !== l.unitId)
        .map((l) => l.unitId)
    ),
  ]
  const priceRows = itemIds.length
    ? await db
        .select({
          itemId: itemUnitPrices.itemId,
          unitId: itemUnitPrices.unitId,
          sellingPrice: itemUnitPrices.sellingPrice,
        })
        .from(itemUnitPrices)
        .where(
          and(
            eq(itemUnitPrices.orgId, orgId),
            inArray(itemUnitPrices.itemId, itemIds)
          )
        )
    : []
  const collectionIds = [...new Set(itemRows.map((r) => r.unitCollectionId))]
  const factorRows =
    collectionIds.length && nonBaseUnitIds.length
      ? await db
          .select({
            unitCollectionId: unitCollectionUnits.unitCollectionId,
            unitId: unitCollectionUnits.unitId,
            factor: unitCollectionUnits.conversionFactor,
          })
          .from(unitCollectionUnits)
          .where(
            and(
              inArray(unitCollectionUnits.unitCollectionId, collectionIds),
              inArray(unitCollectionUnits.unitId, nonBaseUnitIds)
            )
          )
      : []
  // Single-unit items carry a hidden one-unit collection, so a unit an active global conversion
  // connects to the base unit has no row there (#568). The map means base units per one of the
  // unit, so a rule running from the base unit is inverted.
  const unitFactors = new Map(factorRows.map((r) => [`${r.unitCollectionId}:${r.unitId}`, r.factor]))
  const pending = lines
    .map((l) => ({ unitId: l.unitId, item: itemsById.get(l.itemId) }))
    .filter(
      (p): p is { unitId: string; item: PosPricingItem } =>
        p.item != null &&
        p.item.unitMode !== "collection" &&
        p.item.baseUnitId !== p.unitId &&
        !unitFactors.has(`${p.item.unitCollectionId}:${p.unitId}`)
    )
  if (pending.length) {
    const baseUnitIds = [...new Set(pending.map((p) => p.item.baseUnitId))]
    const requestedUnitIds = [...new Set(pending.map((p) => p.unitId))]
    const rules = await db
      .select({
        fromUnitId: unitConversions.fromUnitId,
        toUnitId: unitConversions.toUnitId,
        factor: unitConversions.factor,
      })
      .from(unitConversions)
      .where(
        and(
          eq(unitConversions.orgId, orgId),
          eq(unitConversions.isActive, true),
          or(
            and(
              inArray(unitConversions.fromUnitId, baseUnitIds),
              inArray(unitConversions.toUnitId, requestedUnitIds)
            ),
            and(
              inArray(unitConversions.fromUnitId, requestedUnitIds),
              inArray(unitConversions.toUnitId, baseUnitIds)
            )
          )
        )
      )
    const byPair = new Map(rules.map((r) => [`${r.fromUnitId}:${r.toUnitId}`, r.factor]))
    for (const p of pending) {
      const factor = globalUnitFactor(byPair, p.item.baseUnitId, p.unitId)
      if (factor) unitFactors.set(`${p.item.unitCollectionId}:${p.unitId}`, factor)
    }
  }

  // The organization row was already read for the sale's currency and timezone (orgSettings), so pricing
  // does not read it a second time (#1549).
  return {
    digits: currencyDigits(currency ?? "USD"),
    items: itemsById,
    unitSellingPrices: new Map(
      priceRows.map((r) => [`${r.itemId}:${r.unitId}`, r.sellingPrice])
    ),
    unitFactors,
  }
}

export type PosSaleOutcome =
  | { kind: "COMPLETED"; sale: PosSale }
  /** Steps remain. The cashier's client sends the next request; the sale is resumable until it completes. */
  | { kind: "PROGRESS"; sale: PosSale }
  | { kind: "RETRYABLE"; sale: PosSale; code: string }
  | { kind: "COMPENSATED"; sale: PosSale; code: string; detail?: string }
  | { kind: "IN_PROGRESS"; sale: PosSale }
  /** A cashier cancelled this sale: its documents are reversed and no step will run again. */
  | { kind: "CANCELLED"; sale: PosSale }
  | { kind: "CONFLICT" }
  | { kind: "INVALID"; code: string }
  /** The cashier is missing a selling-path grant; refused before anything was written (#1858). */
  | { kind: "FORBIDDEN"; code: string; detail: string }

export interface PosSaleServiceDeps {
  db: DB
  services: PosSaleServices
  /** One resolution of what the cashier may do in this organization, for the grant preflight (#1858). */
  permissions: {
    resolve(orgId: string, userId: string): Promise<EffectivePermissions>
  }
  orgSettings: {
    get(orgId: string): Promise<{ timezone: string | null; currency: string | null } | null>
  }
}

export function createPosSaleService({
  db,
  services,
  permissions,
  orgSettings,
}: PosSaleServiceDeps) {
  /**
   * Refuse a sale whose cashier is missing a selling-path grant, naming every missing grant (#1858).
   *
   * Each document step runs as the cashier, so a missing grant used to surface part-way through, after
   * an earlier step had written a document whose cleanup needs a delete grant the same role may not
   * hold — the unreferenced DRAFT order this issue evidences. Checked before anything is written, a
   * permission-denied sale leaves no residue, and the refusal names the grants an admin has to add.
   */
  const preflight = async (
    actorId: string,
    orgId: string
  ): Promise<PosSaleOutcome | null> => {
    const missing = missingPosSalePermissions(
      await permissions.resolve(orgId, actorId)
    )
    if (missing.length === 0) return null
    return {
      kind: "FORBIDDEN",
      code: RoleErrorCode.ROLE_PERMISSION_DENIED,
      detail: `You do not have permission to perform this action (missing ${missing.join(", ")})`,
    }
  }

  const loadDto = async (orgId: string, key: string): Promise<PosSale> => {
    const [r] = await db
      .select()
      .from(posSales)
      .where(and(eq(posSales.orgId, orgId), eq(posSales.idempotencyKey, key)))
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
      taxStatus: r!.taxStatus as PosSale["taxStatus"],
      createdBy: r!.createdBy,
      createdAt: r!.createdAt.toISOString(),
      updatedAt: r!.updatedAt.toISOString(),
    }
  }

  /** One posting lifecycle per request: the engine skips finished steps and stops after one new one. */
  const runOneStep = async (
    actorId: string,
    orgId: string,
    key: string,
    requestHash: string,
    resolved: PosSaleResolvedRequest,
    taxStatus: PosSaleTaxStatus,
    createdBy: string | null,
    maxSteps: number
  ): Promise<PosSaleRunResult> => {
    const ports = createPosSalePorts(services, {
      actorId,
      orgId,
      partyId: resolved.partyId,
      today: resolved.today,
      request: {
        lines: resolved.lines,
        paymentMethod: resolved.paymentMethod,
        taxCodeId: resolved.taxCodeId,
      },
      paymentAccountId: resolved.paymentAccountId,
      warehouseByLocation: resolved.warehouseByLocation,
    })
    const engine = createPosSaleEngine(
      createPosSaleStore({
        db,
        partyId: resolved.partyId,
        createdBy,
        taxStatus,
        resolvedRequest: resolved,
      }),
      ports
    )
    return engine.run(orgId, key, requestHash, maxSteps)
  }

  const outcomeOf = (run: PosSaleRunResult, sale: PosSale): PosSaleOutcome => {
    switch (run.kind) {
      case "COMPLETED":
        return { kind: "COMPLETED", sale }
      case "PROGRESS":
        return { kind: "PROGRESS", sale }
      case "IN_PROGRESS":
        return { kind: "IN_PROGRESS", sale }
      case "CANCELLED":
        return { kind: "CANCELLED", sale }
      case "RETRYABLE":
        return { kind: "RETRYABLE", sale, code: run.code }
      case "CONFLICT":
        return { kind: "CONFLICT" }
      default:
        // The failing step's own message travels with the code (#1855), so the route can name the permission.
        return { kind: "COMPENSATED", sale, code: run.code, ...(run.detail ? { detail: run.detail } : {}) }
    }
  }

  return {
    /** Sales history, newest first. Needs the right to read sales invoices (checked by the route). */
    async list(orgId: string, limit: number): Promise<PosSaleList> {
      const rows = await db
        .select({
          id: posSales.id,
          status: posSales.status,
          taxStatus: posSales.taxStatus,
          resolvedRequest: posSales.resolvedRequest,
          createdAt: posSales.createdAt,
          isWalkIn: parties.isWalkIn,
          invoiceId: posSales.salesInvoiceId,
          invoiceNumber: salesInvoices.number,
          customerName: salesInvoices.customerNameSnapshot,
          partyName: parties.displayName,
          currency: salesInvoices.currency,
          total: salesInvoices.totalAmount,
          orderCurrency: salesOrders.currency,
          orderTotal: salesOrders.totalAmount,
        })
        .from(posSales)
        .leftJoin(
          parties,
          and(
            eq(parties.orgId, posSales.orgId),
            eq(parties.id, posSales.partyId)
          )
        )
        .leftJoin(
          salesInvoices,
          and(
            eq(salesInvoices.orgId, posSales.orgId),
            eq(salesInvoices.id, posSales.salesInvoiceId)
          )
        )
        // The order is the first document a sale posts, so a sale that stopped before its invoice still
        // has a real total to show (#1557 review: the history showed a dash for a sale worth 100.00).
        .leftJoin(
          salesOrders,
          and(
            eq(salesOrders.orgId, posSales.orgId),
            eq(salesOrders.id, posSales.salesOrderId)
          )
        )
        .where(eq(posSales.orgId, orgId))
        .orderBy(desc(posSales.createdAt), desc(posSales.id))
        .limit(limit)

      /**
       * What a sale is worth before it has posted anything. Since #1549 the create only prices and records
       * the sale, so a sale abandoned on its first step has no document to read a figure from - and a
       * cashier looking at a PROCESSING row is the person who most needs to know what it is worth.
       *
       * The figure is the sum of the lines priced at create, through the same per-line rule the order
       * applies (`computeLineAmounts`), so it is the number the order posts. It is only offered when the
       * organization has no tax configuration: with one, the classifier answers per document and a taxed
       * total is not known until the order exists, so printing a pre-tax figure would be a wrong number.
       */
      const pricedTotal = (r: (typeof rows)[number]): bigint | null => {
        if (r.status !== "PROCESSING") return null
        if (r.taxStatus !== "TAX_NOT_CONFIGURED" || !r.resolvedRequest) return null
        return sumLineAmounts(
          r.resolvedRequest.lines.map((l) =>
            computeLineAmounts(l.quantity, l.unitPrice, l.discountAmount ?? "0", {
              discountRateBps: 0,
              taxRateBps: l.taxRateBps,
            })
          )
        ).total
      }

      const items = rows.map((r) => {
        // Newest document first: the invoice, then the confirmed order it came from.
        const documentTotal = r.total ?? r.orderTotal
        const priced = documentTotal == null ? pricedTotal(r) : null
        return {
          id: r.id,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
          customerName: r.customerName ?? r.partyName ?? null,
          isWalkIn: r.isWalkIn ?? false,
          invoiceId: r.invoiceId,
          invoiceNumber: r.invoiceNumber ?? null,
          currency: r.currency ?? r.orderCurrency ?? null,
          total:
            documentTotal != null
              ? String(documentTotal)
              : priced == null
                ? null
                : String(priced),
        }
      })
      // A sale with no document yet has no currency of its own either. The organization's currency is
      // what its order will be written in, so that is what the row says.
      if (items.some((i) => i.total != null && i.currency == null)) {
        const settings = await orgSettings.get(orgId)
        for (const item of items) {
          if (item.total != null && item.currency == null)
            item.currency = settings?.currency ?? null
        }
      }
      return { items }
    },

    /** The receipt of a completed sale, read from its own invoice and payment so a reprint never changes. */
    async receipt(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<
      PosSaleReceipt | { error: "NOT_FOUND" | "NOT_COMPLETED" | "UNAVAILABLE" }
    > {
      const [sale] = await db
        .select({ row: posSales, isWalkIn: parties.isWalkIn })
        .from(posSales)
        .leftJoin(
          parties,
          and(
            eq(parties.orgId, posSales.orgId),
            eq(parties.id, posSales.partyId)
          )
        )
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
      if (!sale) return { error: "NOT_FOUND" }
      if (
        sale.row.status !== "COMPLETED" ||
        !sale.row.salesInvoiceId ||
        !sale.row.customerPaymentId
      )
        return { error: "NOT_COMPLETED" }
      const invoice = await services.invoices.get(
        actorId,
        orgId,
        sale.row.salesInvoiceId
      )
      const payment = await services.payments.get(
        actorId,
        orgId,
        sale.row.customerPaymentId
      )
      if (!invoice.success || !payment.success) return { error: "UNAVAILABLE" }
      const [org] = await db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, orgId))
      const inv = invoice.data
      return {
        saleId: sale.row.id,
        organizationName: org?.name ?? "",
        invoiceNumber: inv.number ?? "",
        date: inv.invoiceDate ?? sale.row.createdAt.toISOString().slice(0, 10),
        createdAt: sale.row.createdAt.toISOString(),
        customerName: inv.customerName ?? null,
        isWalkIn: sale.isWalkIn ?? false,
        currency: inv.currency ?? "",
        lines: (inv.lines ?? []).map((l) => ({
          itemName: l.itemName ?? null,
          unitSymbol: l.unitSymbol ?? null,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount,
          taxRateBps: l.taxRateBps,
          lineTotal: l.lineTotal,
        })),
        subtotal: inv.subtotal ?? inv.total,
        discountAmount: inv.discountAmount ?? "0",
        taxAmount: inv.taxAmount ?? "0",
        total: inv.total,
        taxStatus: sale.row.taxStatus as PosSale["taxStatus"],
        // A quick sale pays either cash or the Card Clearing account, which is a bank-kind payment account.
        paymentMethod: payment.data.method === "cash" ? "CASH" : "CARD",
        paymentNumber: payment.data.number ?? null,
      }
    },

    /** Create a quick sale, or resume the one that already has this idempotency key. */
    async create(
      actorId: string,
      orgId: string,
      body: CreatePosSale
    ): Promise<PosSaleOutcome> {
      // Grants first (#1858): a cashier missing one is refused before the walk-in customer, the card
      // clearing account or the sale row is written, so the refusal leaves nothing behind.
      const refused = await preflight(actorId, orgId)
      if (refused) return refused
      const locationIds = [...new Set(body.lines.map((l) => l.locationId))]
      // One round trip for every stock location on the sale, not one per location (#1549).
      const locationRows = await db
        .select({
          id: warehouseLocations.id,
          warehouseId: warehouseLocations.warehouseId,
        })
        .from(warehouseLocations)
        .where(
          and(
            eq(warehouseLocations.orgId, orgId),
            inArray(warehouseLocations.id, locationIds)
          )
        )
      if (locationRows.length !== locationIds.length)
        return { kind: "INVALID", code: "SALES_ORDER_LOCATION_NOT_FOUND" }
      const warehouseByLocation: Record<string, string> = Object.fromEntries(
        locationRows.map((l) => [l.id, l.warehouseId])
      )

      // Tax first (#1041): the classifier answers before anything is created, so a line whose classification is
      // missing stops the sale instead of being priced at zero. A sale with no tax configuration at all is
      // allowed and recorded as such; a resolved code travels with the order line, which prices it.
      const settings = await orgSettings.get(orgId)
      const tax = await resolvePosTax(
        db,
        orgId,
        todayIn(settings?.timezone ?? "UTC")
      )
      if (tax.kind === "INVALID") return { kind: "INVALID", code: tax.code }

      // Server price authority (#801): resolve each line from the stored prices and reject conflicts,
      // free-form discounts and client tax rates before anything is created.
      const pricing = await loadPricingContext(
        db,
        orgId,
        body.lines,
        settings?.currency ?? null
      )
      const resolvedLines: CreatePosSale["lines"] = []
      for (const l of body.lines) {
        const priced = pricePosLine(l, pricing)
        if (!priced.ok) return { kind: "INVALID", code: priced.code }
        resolvedLines.push({
          ...l,
          unitPrice: priced.unitPrice,
          discountAmount: priced.discountAmount,
          taxRateBps: priced.taxRateBps,
        })
      }
      const resolvedBody: CreatePosSale = { ...body, lines: resolvedLines }

      const partyId = body.customerId ?? (await ensureWalkInCustomer(db, orgId))
      const paymentAccountId =
        body.paymentMethod === "CARD"
          ? (await ensureCardClearingAccount(db, orgId)).accountId
          : (body.paymentAccountId ?? null)

      const resolved: PosSaleResolvedRequest = {
        lines: resolvedBody.lines,
        paymentMethod: body.paymentMethod,
        taxCodeId: tax.kind === "TAXED" ? tax.taxCodeId : null,
        paymentAccountId,
        partyId,
        isWalkIn: !body.customerId,
        today: todayIn(settings?.timezone ?? "UTC"),
        warehouseByLocation,
      }
      // Create prices the sale and writes the row; it posts no document. The order, delivery, invoice and
      // payment are four posting lifecycles, and the create request plus the first of them was already at the
      // 50-subrequest limit on its own (#1549), so the client drives all four through /advance.
      const run = await runOneStep(
        actorId,
        orgId,
        body.idempotencyKey,
        posSaleRequestHash(resolvedBody),
        resolved,
        posSaleTaxStatus(tax),
        actorId,
        0
      )
      if (run.kind === "CONFLICT") return { kind: "CONFLICT" }
      const sale = await loadDto(orgId, body.idempotencyKey)
      sale.isWalkIn = resolved.isWalkIn
      return outcomeOf(run, sale)
    },

    /**
     * Run the next step of a sale the cashier's client is driving (#1549). Every step resumes from the request
     * the sale was priced from, so nothing is re-priced, and a step already done is skipped rather than redone.
     * An abandoned sale is picked up exactly where it stopped, including one that failed at a step.
     */
    async advance(
      actorId: string,
      orgId: string,
      saleId: string
    ): Promise<PosSaleOutcome> {
      const [row] = await db
        .select()
        .from(posSales)
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, saleId)))
      if (!row) return { kind: "INVALID", code: "POS_SALE_NOT_FOUND" }
      const resolved = row.resolvedRequest
      if (!resolved) return { kind: "INVALID", code: "POS_SALE_NOT_FOUND" }
      // The same grant preflight as create (#1858), while the sale is still in flight: grants can be
      // revoked between create and the step that needs them, and a sale recorded before the preflight
      // existed reaches its first document here. A finished sale is left to the engine, which returns
      // it as it stands.
      if (
        (row.status === "PROCESSING" || row.status === "FAILED") &&
        (!row.salesOrderId ||
          !row.salesDeliveryId ||
          !row.salesInvoiceId ||
          !row.customerPaymentId)
      ) {
        const refused = await preflight(actorId, orgId)
        if (refused) return refused
      }
      const run = await runOneStep(
        actorId,
        orgId,
        row.idempotencyKey,
        row.requestHash,
        resolved,
        row.taxStatus as PosSaleTaxStatus,
        row.createdBy,
        1
      )
      const sale = await loadDto(orgId, row.idempotencyKey)
      sale.isWalkIn = resolved.isWalkIn
      return outcomeOf(run, sale)
    },

    /**
     * Cancel a quick sale from the register (#1613): reverse every document it already posted, then record
     * the row as CANCELLED. The order matters: the status is written only after the reversal succeeded, so a
     * row that reads CANCELLED is a row whose documents are reversed. A failed reversal leaves the row
     * untouched and says so, because a half-reversed sale is the state this route exists to prevent.
     *
     * The cancel takes the sale's step lease before it reverses anything (#1613 review). Without it, a cancel could
     * reverse while a step was still posting, and whichever write landed last decided the status: a sale could be
     * marked cancelled after it completed, or completed over a cancellation. A sale whose lease is live is busy,
     * not cancelled, and the cashier is told to retry.
     */
    async cancel(
      actorId: string,
      orgId: string,
      saleId: string
    ): Promise<PosSaleCancelOutcome> {
      const [row] = await db
        .select()
        .from(posSales)
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, saleId)))
      if (!row) return { kind: "NOT_FOUND" }

      const decision = cancelDecision(row.status as PosSaleStatus)
      if (decision === "ALREADY") {
        const sale = await loadDto(orgId, row.idempotencyKey)
        sale.isWalkIn = row.resolvedRequest?.isWalkIn ?? false
        return { kind: "CANCELLED", sale }
      }
      // A completed sale is reversed through its own invoice and payment, not from the till; a sale the
      // system already compensated is already over and its record must not be overwritten.
      if (decision === "REFUSE") return { kind: "NOT_CANCELLABLE" }
      // The documents can only be reversed with the context the sale was priced from. A row from before
      // #1549 has none, so it cannot be reversed safely from here and is refused rather than guessed at.
      const resolved = row.resolvedRequest
      if (!resolved) return { kind: "NOT_CANCELLABLE" }

      const store = createPosSaleStore({
        db,
        partyId: row.partyId,
        createdBy: row.createdBy,
        taxStatus: row.taxStatus as PosSaleTaxStatus,
        resolvedRequest: resolved,
      })
      const found = await store.findById(orgId, saleId)
      if (!found) return { kind: "NOT_FOUND" }

      // One writer at a time on this sale. A live lease means a step is posting right now, and reversing its
      // documents underneath it is the race this route exists to close. The token it returns is this cancel's claim
      // on the lease (#1672): the release and the status write below name it, so a runner that outlived its own
      // lease can no longer clear this cancel's lease or write the status underneath the reversal.
      const token = await store.claimLease(orgId, saleId)
      if (!token) return { kind: "IN_PROGRESS" }

      const ports = createPosSalePorts(services, {
        actorId,
        orgId,
        partyId: resolved.partyId,
        today: resolved.today,
        request: {
          lines: resolved.lines,
          paymentMethod: resolved.paymentMethod,
          taxCodeId: resolved.taxCodeId,
        },
        paymentAccountId: resolved.paymentAccountId,
        warehouseByLocation: resolved.warehouseByLocation,
      })
      let reversal: { ok: true; id: string } | { ok: false; code: string }
      try {
        reversal = await ports.compensate(found.sale)
      } catch {
        // A throw here is the same fact as a failed reversal: the documents may be partly reversed, so the row
        // keeps its status and the caller is told to retry rather than shown a sale that reads cancelled.
        reversal = { ok: false, code: "TRANSIENT" }
      }
      if (!reversal.ok) {
        // Nothing was cancelled, so the lease is handed back: the cashier's retry must not wait out a lease this
        // request is no longer using, and the row keeps the status it had.
        await store.release(orgId, saleId, token)
        return { kind: "REVERSAL_FAILED", code: reversal.code }
      }

      // The status write is guarded on the sale still being cancellable (#1613 review). If another writer finished
      // it while the reversal ran, the row keeps that status and the cashier is told the sale cannot be cancelled,
      // rather than being shown a cancellation the row does not record.
      if (!(await store.markCancelled(orgId, saleId, token))) {
        await store.release(orgId, saleId, token)
        return { kind: "NOT_CANCELLABLE" }
      }
      const sale = await loadDto(orgId, row.idempotencyKey)
      sale.isWalkIn = resolved.isWalkIn
      return { kind: "CANCELLED", sale }
    },
  }
}

/** What a cancel attempt did (#1613). `CANCELLED` is the success shape for both a first and a repeat press. */
export type PosSaleCancelOutcome =
  | { kind: "CANCELLED"; sale: PosSale }
  | { kind: "NOT_FOUND" }
  /** COMPLETED (reverse it through its own documents) or COMPENSATED (already reversed by the system). */
  | { kind: "NOT_CANCELLABLE" }
  /** A step of this sale is running right now. Nothing was reversed; retry when the sale settles. */
  | { kind: "IN_PROGRESS" }
  /** The reversal did not finish, so the row was left exactly as it was. Retry. */
  | { kind: "REVERSAL_FAILED"; code: string }

export type PosSaleService = ReturnType<typeof createPosSaleService>
