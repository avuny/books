import type {
  ActivityLogAction,
  PaymentTermMethod,
  PermissionKey,
  SalesOrderErrorCode,
  SalesOrderOffsetListQuery,
  RoleErrorCode,
} from "@avuny/contracts"
import type { NewSalesOrder, NewSalesOrderLine, SalesOrder, SalesOrderLine, Tx } from "@avuny/db"
import type { ReleaseLineResult, ReserveInput, ReserveResult } from "../inventory-reservation/index.js"

/**
 * The resolver's own codes are part of this union so an unmapped or invalid tax configuration stops the order
 * with the code that names it (#1390), the way the POS path already does, rather than a generic rejection.
 */
export type TaxClassificationCode =
  | "TAX_CLASS_UNRESOLVED"
  | "TAX_RULE_UNRESOLVED"
  | "TAX_RULE_INVALID"
  | "TAX_JURISDICTION_REQUIRED"

export type Code = SalesOrderErrorCode | RoleErrorCode | TaxClassificationCode

export interface SalesOrderDetailRow extends SalesOrder {
  partyName?: string | null
  warehouseName?: string | null
  createdByName?: string | null
}

export interface SalesOrderLineDetailRow extends SalesOrderLine {
  itemName?: string | null
  warehouseName?: string | null
  locationName?: string | null
  locationCode?: string | null
  unitName?: string | null
  unitSymbol?: string | null
}

export interface SalesOrderListRow {
  order: SalesOrder
  partyName: string | null
  lineCount: number
}

export type NewLine = Omit<NewSalesOrderLine, "orgId" | "id" | "salesOrderId">

export interface SalesOrderRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  /** Highest numeric suffix among the organization's PO numbers (0 when none). */
  maxNumberSuffix(orgId: string, tx?: Tx): Promise<number>
  insertAggregate(
    orgId: string,
    values: Omit<NewSalesOrder, "orgId">,
    lines: readonly NewLine[],
    tx?: Tx
  ): Promise<{ ok: true; row: SalesOrder; lines: SalesOrderLine[] } | { ok: false; reason: "number_taken" }>
  findAggregate(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: SalesOrder; lines: SalesOrderLine[] } | null>
  findDetail(
    orgId: string,
    id: string,
    tx?: Tx
  ): Promise<{ row: SalesOrderDetailRow; lines: SalesOrderLineDetailRow[] } | null>
  list(
    orgId: string,
    query: SalesOrderOffsetListQuery
  ): Promise<{ rows: SalesOrderListRow[]; total: number }>
  updateHeader(
    orgId: string,
    id: string,
    patch: Partial<Omit<NewSalesOrder, "orgId" | "id">>,
    tx?: Tx
  ): Promise<SalesOrder | null>
  replaceLines(orgId: string, id: string, lines: readonly NewLine[], tx?: Tx): Promise<SalesOrderLine[]>
  /** Re-stamps the tax fields of one line at confirmation (amounts, rate version). */
  setLineTax(
    orgId: string,
    lineId: string,
    patch: { lineNetAmount: number; taxAmount: number; lineTotalAmount: number; taxRateVersionId: string | null },
    tx: Tx
  ): Promise<void>
  /** Writes the reserved and cancelled counters of one line in a single update. */
  setLineCounters(
    orgId: string,
    lineId: string,
    counters: { reservedBaseQty?: string; cancelledBaseQty?: string; deliveredBaseQty?: string; invoicedBaseQty?: string },
    tx?: Tx
  ): Promise<void>
  /** Locks and returns the lines of an order for a counter update inside a posting transaction. */
  lockLines(orgId: string, id: string, tx: Tx): Promise<SalesOrderLine[]>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
  /** True when any posted delivery references the order. Always false until sales delivery exists. */
  hasDeliveries(orgId: string, id: string, tx?: Tx): Promise<boolean>
}

export type ItemUnitResolution =
  | {
      ok: true
      baseUnitId: string
      factor: string
      /** Where the factor came from (#568): the base unit, the item's collection, or a global rule. */
      factorSource: "base" | "collection" | "global"
      /** The conversion the factor was read from, or null for the base unit and collection factors. */
      derivedFrom: { fromUnitId: string; toUnitId: string } | null
    }
  | {
      ok: false
      reason: "item_not_found" | "item_inactive" | "item_not_stocked" | "unit_not_in_collection"
    }

export type LocationResolution =
  | { ok: true }
  | {
      ok: false
      reason:
        | "warehouse_not_found"
        | "warehouse_not_physical"
        | "location_not_found"
        | "location_not_in_warehouse"
        | "location_not_stockable"
        | "location_blocked"
    }

/** Batch keys, so a document's lines can be answered from one round trip per port (#1573). */
export const itemUnitKey = (itemId: string, unitId: string) => `${itemId}:${unitId}`
export const locationKey = (warehouseId: string, locationId: string) => `${warehouseId}:${locationId}`

export interface ItemUnitPort {
  resolve(orgId: string, itemId: string, unitId: string, tx?: Tx): Promise<ItemUnitResolution>
  /**
   * The same answers for every line of a document, in one round trip (#1573). Keyed by `itemUnitKey`;
   * a request that appears twice is answered once.
   */
  resolveMany(
    orgId: string,
    requests: readonly { itemId: string; unitId: string }[],
    tx?: Tx
  ): Promise<Map<string, ItemUnitResolution>>
}

export interface LocationPort {
  validate(
    orgId: string,
    warehouseId: string,
    locationId: string,
    tx?: Tx
  ): Promise<LocationResolution>
  /** The same answers for every line of a document, in one round trip (#1573). */
  validateMany(
    orgId: string,
    requests: readonly { warehouseId: string; locationId: string }[],
    tx?: Tx
  ): Promise<Map<string, LocationResolution>>
}

export interface CustomerPort {
  assertActiveCustomer(
    orgId: string,
    partyId: string,
    tx?: Tx
  ): Promise<{ ok: true } | { ok: false; reason: "party_not_found" | "party_not_customer" | "party_inactive" }>
}

export interface PaymentTermRef {
  id: string
  name: string
  method: PaymentTermMethod
  days: number
  isActive: boolean
}

export interface PaymentTermPort {
  /** Seeds system terms when needed and returns the default term. */
  getDefault(orgId: string): Promise<PaymentTermRef | null>
  get(orgId: string, id: string, tx?: Tx): Promise<PaymentTermRef | null>
}

export interface OrgSettingsPort {
  get(orgId: string): Promise<{ currency: string; timezone: string } | null>
}

export interface ReservationPort {
  reserve(orgId: string, input: ReserveInput, tx: Tx): Promise<ReserveResult>
  release(orgId: string, sourceType: string, sourceId: string, tx: Tx): Promise<ReleaseLineResult[]>
}

/** Document quota port (DOCUMENT-QUOTAS.md). Runs inside the creating transaction. */
export interface DocumentQuotaPort {
  consume(
    tx: Tx,
    input: { orgId: string; documentId: string; createdAt?: Date }
  ): Promise<{ ok: true } | { ok: false; limit: number; used: number }>
}

/** What the order needs from the tax module (one call per document, writes in the caller's transaction). */
export type { TaxPort } from "../tax/tax-port.js"
import type { TaxPort } from "../tax/tax-port.js"
import type { DocumentTaxResolution } from "../tax/document-tax.js"

/** The shared classification, so the order does not grow its own copy of the tax rules. */
export interface TaxClassificationPort {
  resolve(orgId: string, taxDate: string): Promise<DocumentTaxResolution>
  /**
   * The same classifier asked about every line of the document (#1396): it reads each item's tax class and its
   * category's, so it can refuse a line that is unmapped while the organization is configured, which the
   * document-level answer cannot tell apart from a deliberately untaxed line.
   *
   * Batched on purpose (#1573): the rules and the "has any active tax code" answer are read once for the
   * document and the classes for all its items in one query, so the per-line answer costs no extra round
   * trips. A per-line call would multiply two queries by the line count on the path #1573 exists to shrink.
   */
  resolveLines(
    orgId: string,
    taxDate: string,
    itemIds: readonly string[]
  ): Promise<Map<string, DocumentTaxResolution>>
}

export interface SalesOrderServiceDeps {
  repository: SalesOrderRepository
  /** Optional so unit tests without a database can omit it. Production wiring always sets it. */
  quota?: DocumentQuotaPort
  items: ItemUnitPort
  locations: LocationPort
  customers: CustomerPort
  paymentTerms: PaymentTermPort
  orgSettings: OrgSettingsPort
  reservations: ReservationPort
  /** Optional so tests and orgs without the tax module keep the legacy rate-in-basis-points path. */
  tax?: TaxPort
  /**
   * The document-level classification (#1390). Required, not optional: a line has to record the document's
   * outcome, and a missing port has no honest value to write - defaulting it would label a configured
   * organization's line as unconfigured, which is the mislabelling this column exists to prevent.
   */
  taxClassification: TaxClassificationPort
  permissions: {
    check(
      actor: { userId: string },
      action: PermissionKey,
      scope: { resourceId: string; orgId: string }
    ): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}
