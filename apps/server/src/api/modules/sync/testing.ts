import { fail, ok, type Result } from "@avuny/utils"
import type {
  SyncAppliedMutation,
  SyncAttachment,
  SyncAuditChainEntry,
  SyncCapture,
  SyncChangeLog,
  SyncReconciliationRun,
  SyncState,
  SyncTombstone,
  Tx,
} from "@avuny/db"
import type { SyncMutation } from "@avuny/contracts/sync"
import type { ConsumeDocumentQuotaResult } from "@avuny/entitlements"
import type {
  ActivityLog,
  ActivityLogEntry,
  DeliveryPort,
  InvoicePort,
  MembershipPort,
  PaymentPort,
  PeriodPort,
  PermissionChecker,
  QuotaPort,
  ReferencePort,
  SalesOrderPort,
  StockPort,
  SyncRepository,
} from "./sync.types.js"

export const SYNC_TEST_NOW = new Date("2026-11-30T10:00:00Z")

/**
 * Unwrap a service Result in tests: asserts success and returns the
 * data, narrowing the Ok | Fail union. `expect().toBe(true)` alone
 * does not narrow the type, so bare `result.data` never typechecks —
 * use this at every success site instead. This throws (no vitest
 * import): testing.ts is re-exported by the module index, so it is
 * part of the production import graph and must not import vitest.
 */
export function unwrapOk<T, E extends string>(result: Result<T, E>): T {
  if (!result.success) {
    throw new Error(`expected ok, got ${result.error}: ${result.msg}`)
  }
  return result.data
}

export function makeSyncMutation(
  overrides: Partial<SyncMutation> = {}
): SyncMutation {
  return {
    id: "0196a000-0000-7000-8000-000000000001",
    entity: "sales_order",
    entityId: "0196a000-0000-7000-8000-000000000002",
    op: "create",
    patch: {
      partyId: "0196a000-0000-7000-8000-000000000003",
      orderDate: "2026-11-30",
      lines: [
        {
          itemId: "0196a000-0000-7000-8000-000000000004",
          locationId: "0196a000-0000-7000-8000-000000000005",
          unitId: "0196a000-0000-7000-8000-000000000006",
          orderedQty: "1",
          unitPrice: "12500",
        },
      ],
    },
    schemaVersion: 1,
    deviceId: "0196a000-0000-7000-8000-000000000007",
    clientTimestamp: "2026-11-30T10:00:00.000Z",
    ...overrides,
  }
}

export function makeChangeLogRow(
  overrides: Partial<SyncChangeLog> = {}
): SyncChangeLog {
  return {
    changeId: 1,
    orgId: "org-1",
    entity: "sales_order",
    entityId: "server-order-1",
    clientEntityId: "0196a000-0000-7000-8000-000000000002",
    serverEntityId: "server-order-1",
    op: "upsert",
    payload: { id: "server-order-1" },
    version: 1,
    actorId: "actor-1",
    deviceId: "0196a000-0000-7000-8000-000000000007",
    createdAt: SYNC_TEST_NOW,
    ...overrides,
  }
}

/**
 * In-memory SyncRepository for unit tests: org-scoped; claim semantics
 * mirror INSERT ... ON CONFLICT DO NOTHING (a second claim of the same
 * key returns null); versions resolve by server id OR client id, like
 * the Drizzle repository.
 */
export function createFakeSyncRepository(
  initialChanges: SyncChangeLog[] = []
): SyncRepository & {
  applied: Map<string, SyncAppliedMutation>
  changes: SyncChangeLog[]
  captures: Map<string, SyncCapture>
  tombstones: SyncTombstone[]
  states: Map<string, SyncState>
  attachments: Map<string, SyncAttachment>
  auditChain: SyncAuditChainEntry[]
  reconciliationRuns: SyncReconciliationRun[]
} {
  const applied = new Map<string, SyncAppliedMutation>()
  const changes: SyncChangeLog[] = initialChanges.map((r) => ({ ...r }))
  const captures = new Map<string, SyncCapture>()
  const tombstones: SyncTombstone[] = []
  const states = new Map<string, SyncState>()
  const attachments = new Map<string, SyncAttachment>()
  const auditChain: SyncAuditChainEntry[] = []
  const reconciliationRuns: SyncReconciliationRun[] = []
  let changeSeq = changes.length + 1
  let captureSeq = 1
  let attachmentSeq = 1
  let chainSeq = 0

  const keyOf = (orgId: string, key: string) => `${orgId}:${key}`

  const repo: SyncRepository = {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return fn({} as Tx)
    },

    async findApplied(orgId, idempotencyKey) {
      return applied.get(keyOf(orgId, idempotencyKey)) ?? null
    },

    async claimApplied(values) {
      const key = keyOf(values.orgId, values.idempotencyKey)
      if (applied.has(key)) return null
      const row: SyncAppliedMutation = {
        idempotencyKey: values.idempotencyKey,
        orgId: values.orgId,
        payloadHash: values.payloadHash,
        result: values.result,
        createdAt: SYNC_TEST_NOW,
      }
      applied.set(key, row)
      return { ...row }
    },

    async updateAppliedResult(orgId, idempotencyKey, result) {
      const row = applied.get(keyOf(orgId, idempotencyKey))
      if (row) row.result = result
    },

    async insertChange(values) {
      const row: SyncChangeLog = {
        changeId: changeSeq++,
        createdAt: SYNC_TEST_NOW,
        ...values,
      } as SyncChangeLog
      changes.push(row)
      return { ...row }
    },

    async latestVersion(orgId, entity, entityId) {
      const matches = changes
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.entity === entity &&
            (r.entityId === entityId || r.clientEntityId === entityId)
        )
        .sort((a, b) => b.changeId - a.changeId)
      return matches[0]?.version ?? null
    },

    async resolveServerId(orgId, entity, clientEntityId) {
      const matches = changes
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.entity === entity &&
            r.clientEntityId === clientEntityId
        )
        .sort((a, b) => b.changeId - a.changeId)
      return matches[0]?.serverEntityId ?? null
    },

    async listChanges(orgId, afterChangeId, limit) {
      return changes
        .filter(
          (r) =>
            r.orgId === orgId &&
            (afterChangeId === null || r.changeId > afterChangeId)
        )
        .sort((a, b) => a.changeId - b.changeId)
        .slice(0, limit + 1)
        .map((r) => ({ ...r }))
    },

    async insertTombstone(values) {
      const row: SyncTombstone = {
        id: `tombstone-${tombstones.length + 1}`,
        deletedAt: SYNC_TEST_NOW,
        ...values,
      }
      tombstones.push(row)
      return { ...row }
    },

    async oldestTombstoneChangeId(orgId) {
      const mine = tombstones.filter((t) => t.orgId === orgId)
      if (mine.length === 0) return null
      return Math.min(...mine.map((t) => t.changeId))
    },

    async insertCapture(values) {
      const row: SyncCapture = {
        id: `capture-${captureSeq++}`,
        createdAt: SYNC_TEST_NOW,
        updatedAt: SYNC_TEST_NOW,
        // DB default: a fresh capture is CAPTURED. The insert type
        // leaves status optional (the column has a default); the
        // select type requires it, so default before the spread.
        status: "CAPTURED",
        expiresAt: null,
        // Phase 2 promotion columns (null until promoted / failed).
        postedDocumentId: null,
        promotionErrorCode: null,
        // Phase 3 promotion lease columns (null unless PROMOTING).
        promotionStartedAt: null,
        promotionLeaseExpiresAt: null,
        ...values,
      }
      captures.set(`${row.orgId}:${row.entity}:${row.entityId}`, row)
      return { ...row }
    },

    async findCapture(orgId, entity, entityId) {
      return captures.get(`${orgId}:${entity}:${entityId}`) ?? null
    },

    async findCaptureById(orgId, captureId) {
      for (const row of captures.values()) {
        if (row.orgId === orgId && row.id === captureId) return { ...row }
      }
      return null
    },

    async updateCapturePromotion(orgId, captureId, values) {
      for (const row of captures.values()) {
        if (row.orgId === orgId && row.id === captureId) {
          row.status = values.status
          row.postedDocumentId = values.postedDocumentId ?? null
          row.promotionErrorCode = values.promotionErrorCode ?? null
          // Phase 3: leaving PROMOTING always clears the lease.
          row.promotionStartedAt = null
          row.promotionLeaseExpiresAt = null
        }
      }
    },

    async claimPromotion(orgId, captureId, leaseSeconds) {
      for (const row of captures.values()) {
        if (row.orgId !== orgId || row.id !== captureId) continue
        // Mirror the SQL claim: only CAPTURED / FAILED, and only
        // when no live lease is held.
        if (row.status !== "CAPTURED" && row.status !== "FAILED") return null
        if (
          row.promotionLeaseExpiresAt &&
          row.promotionLeaseExpiresAt.getTime() > Date.now()
        ) {
          return null
        }
        const now = new Date()
        row.status = "PROMOTING"
        row.promotionStartedAt = now
        row.promotionLeaseExpiresAt = new Date(now.getTime() + leaseSeconds * 1000)
        return { ...row }
      }
      return null
    },

    async listStalePromotingCaptures(orgId, limit) {
      const now = Date.now()
      return [...captures.values()]
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.status === "PROMOTING" &&
            r.promotionLeaseExpiresAt !== null &&
            r.promotionLeaseExpiresAt.getTime() < now
        )
        .sort(
          (a, b) =>
            (a.promotionStartedAt?.getTime() ?? 0) -
            (b.promotionStartedAt?.getTime() ?? 0)
        )
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },

    async countCapturesByStatus(orgId) {
      const counts: Record<string, number> = {}
      for (const r of captures.values()) {
        if (r.orgId === orgId) counts[r.status] = (counts[r.status] ?? 0) + 1
      }
      return counts
    },

    async listPromotedCaptures(orgId, limit) {
      return [...captures.values()]
        .filter((r) => r.orgId === orgId && r.status === "PROMOTED")
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },

    async listCapturesByStatus(orgId, status, limit) {
      return [...captures.values()]
        .filter((r) => r.orgId === orgId && r.status === status)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },

    async listTombstones(orgId, limit) {
      return tombstones
        .filter((t) => t.orgId === orgId)
        .sort((a, b) => a.deletedAt.getTime() - b.deletedAt.getTime())
        .slice(0, limit)
        .map((t) => ({ ...t }))
    },

    async insertAttachment(values) {
      const row: SyncAttachment = {
        id: `attachment-${attachmentSeq++}`,
        createdAt: SYNC_TEST_NOW,
        updatedAt: SYNC_TEST_NOW,
        // DB default: a fresh upload is PRESIGNED.
        status: "PRESIGNED",
        confirmedAt: null,
        parentEntity: null,
        parentEntityId: null,
        ...values,
      }
      attachments.set(`${row.orgId}:${row.key}`, row)
      return { ...row }
    },

    async findAttachmentByKey(orgId, key) {
      return attachments.get(`${orgId}:${key}`) ?? null
    },

    async updateAttachment(orgId, id, values) {
      for (const row of attachments.values()) {
        if (row.orgId === orgId && row.id === id) {
          Object.assign(row, values, { updatedAt: new Date() })
        }
      }
    },

    async countUnconfirmedAttachments(orgId) {
      return [...attachments.values()].filter(
        (r) => r.orgId === orgId && r.status === "PRESIGNED"
      ).length
    },

    async latestAuditChainEntry(orgId) {
      const mine = auditChain.filter((e) => e.orgId === orgId)
      // Guard the indexed access: spreading a possibly-undefined
      // element makes every property optional in the result type.
      const last = mine[mine.length - 1]
      return last ? { ...last } : null
    },

    async appendAuditChainEntry(values) {
      const row: SyncAuditChainEntry = {
        id: ++chainSeq,
        createdAt: SYNC_TEST_NOW,
        // Nullable insert columns are optional in the insert type;
        // the select type requires them, so default before the spread.
        resourceId: null,
        prevHash: null,
        ...values,
      }
      auditChain.push(row)
      return { ...row }
    },

    async countAuditChainEntries(orgId) {
      return auditChain.filter((e) => e.orgId === orgId).length
    },

    async listAuditChainEntries(orgId, limit) {
      return auditChain
        .filter((e) => e.orgId === orgId)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((e) => ({ ...e }))
    },

    async insertReconciliationRun(values) {
      const row: SyncReconciliationRun = {
        id: `recon-${reconciliationRuns.length + 1}`,
        // DB defaults: a fresh run is "running" and unfinished.
        status: "running",
        finishedAt: null,
        ...values,
      }
      reconciliationRuns.push(row)
      return { ...row }
    },

    async updateReconciliationRun(orgId, id, values) {
      for (const row of reconciliationRuns) {
        if (row.orgId === orgId && row.id === id) Object.assign(row, values)
      }
    },

    async latestReconciliationRun(orgId) {
      const mine = reconciliationRuns.filter((r) => r.orgId === orgId)
      // Guard the indexed access: spreading a possibly-undefined
      // element makes every property optional in the result type.
      const last = mine[mine.length - 1]
      return last ? { ...last } : null
    },

    async listDevices(orgId) {
      return [...states.values()]
        .filter((r) => r.orgId === orgId)
        .sort(
          (a, b) =>
            (b.lastSyncAt?.getTime() ?? 0) - (a.lastSyncAt?.getTime() ?? 0)
        )
        .slice(0, 100)
        .map((r) => ({ ...r }))
    },

    async listPendingCaptures(orgId, limit) {
      return [...captures.values()]
        .filter((r) => r.orgId === orgId && r.status === "CAPTURED")
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },

    async countChangesByEntity(orgId) {
      const counts: Record<string, number> = {}
      for (const r of changes) {
        if (r.orgId === orgId) counts[r.entity] = (counts[r.entity] ?? 0) + 1
      }
      return counts
    },

    async findChangeByServerEntity(orgId, entity, serverEntityId) {
      const matches = changes
        .filter(
          (r) =>
            r.orgId === orgId &&
            r.entity === entity &&
            r.serverEntityId === serverEntityId
        )
        .sort((a, b) => b.changeId - a.changeId)
      return matches[0] ? { ...matches[0] } : null
    },

    async updateCaptureStatus(orgId, captureId, status) {
      for (const row of captures.values()) {
        if (row.orgId === orgId && row.id === captureId) row.status = status
      }
    },

    async countPendingCaptures(orgId) {
      return [...captures.values()].filter(
        (r) => r.orgId === orgId && r.status === "CAPTURED"
      ).length
    },

    async getSyncState(orgId, userId, deviceId) {
      return states.get(`${orgId}:${userId}:${deviceId}`) ?? null
    },

    async upsertSyncState(orgId, userId, deviceId, values) {
      const row: SyncState = {
        orgId,
        userId,
        deviceId,
        lastCheckpoint: values.lastCheckpoint,
        lastSyncAt: SYNC_TEST_NOW,
        schemaVersion: values.schemaVersion,
        createdAt: SYNC_TEST_NOW,
        updatedAt: SYNC_TEST_NOW,
      }
      states.set(`${orgId}:${userId}:${deviceId}`, row)
      return { ...row }
    },
  }

  return { ...repo, applied, changes, captures, tombstones, states, attachments, auditChain, reconciliationRuns }
}

export class FakeActivityLog implements ActivityLog {
  entries: ActivityLogEntry[] = []
  async log(entry: ActivityLogEntry): Promise<void> {
    this.entries.push(entry)
  }
}

export class FakePermissionChecker implements PermissionChecker {
  private _allow: boolean
  checks: { key: string; orgId?: string; resourceId?: string }[] = []
  constructor(allow = true) {
    this._allow = allow
  }
  setAllow(allow: boolean) {
    this._allow = allow
  }
  async check(
    _subject: { userId: string },
    key: Parameters<PermissionChecker["check"]>[1],
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean> {
    this.checks.push({ key, orgId: ctx?.orgId, resourceId: ctx?.resourceId })
    return this._allow
  }
}

/**
 * In-memory org-membership port for unit tests. Defaults to
 * "member"; `setMember(false)` simulates a user outside the org.
 */
export class FakeMembershipPort implements MembershipPort {
  private _isMember: boolean
  checks: { userId: string; orgId: string }[] = []
  constructor(isMember = true) {
    this._isMember = isMember
  }
  setMember(isMember: boolean) {
    this._isMember = isMember
  }
  async isMember(userId: string, orgId: string): Promise<boolean> {
    this.checks.push({ userId, orgId })
    return this._isMember
  }
}

export class FakeSalesOrderPort implements SalesOrderPort {
  created: { actorId: string; orgId: string; input: unknown }[] = []
  createResult: Result<{ id: string; number: string; status: string }, string> =
    ok({ data: { id: "server-order-1", number: "SO-000001", status: "DRAFT" }, msg: "ok" })
  updateResult: Result<{ id: string; number: string; status: string }, string> =
    ok({ data: { id: "server-order-1", number: "SO-000001", status: "DRAFT" }, msg: "ok" })
  deleteResult: Result<{ id: string }, string> = ok({ data: { id: "server-order-1" }, msg: "ok" })
  getResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "server-order-1",
      number: "SO-000001",
      status: "DRAFT",
      partyId: "0196a000-0000-7000-8000-000000000003",
      lines: [
        {
          id: "order-line-1",
          itemId: "0196a000-0000-7000-8000-000000000004",
          unitId: "0196a000-0000-7000-8000-000000000005",
          baseUnitFactor: "1",
          orderedQty: "2",
          orderedBaseQty: "2",
          openToDeliverBaseQty: "2",
          unitPrice: "12500",
          discountAmount: "0",
          discountRateBps: 0,
          taxRateBps: 1500,
          warehouseId: "0196a000-0000-7000-8000-000000000006",
          locationId: null,
        },
      ],
    },
    msg: "ok",
  })
  confirmResult: Result<{ id: string; number: string; status: string }, string> =
    ok({ data: { id: "server-order-1", number: "SO-000001", status: "CONFIRMED" }, msg: "ok" })

  async create(actorId: string, orgId: string, input: unknown) {
    this.created.push({ actorId, orgId, input })
    return this.createResult as never
  }
  async update(actorId: string, orgId: string, serverId: string, input: unknown) {
    void serverId
    void input
    return this.updateResult as never
  }
  async delete(actorId: string, orgId: string, serverId: string) {
    void serverId
    return this.deleteResult as never
  }
  async get(actorId: string, orgId: string, serverId: string) {
    void actorId
    void orgId
    void serverId
    return this.getResult as never
  }
  async confirm(actorId: string, orgId: string, serverId: string, input?: unknown) {
    void actorId
    void orgId
    void serverId
    void input
    return this.confirmResult as never
  }
}

/** Phase 2 promotion fakes: each records calls and returns a canned success the spec can override. */
export class FakeDeliveryPort implements DeliveryPort {
  created: unknown[] = []
  createResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "delivery-1",
      number: "DLV-000001",
      status: "DRAFT",
      notes: null,
      salesOrderId: "server-order-1",
    },
    msg: "ok",
  })
  postResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "delivery-1",
      number: "DLV-000001",
      status: "POSTED",
      notes: null,
      salesOrderId: "server-order-1",
    },
    msg: "ok",
  })
  listResult: Result<Record<string, unknown>[], string> = ok({ data: [], msg: "ok" })

  async createForOrder(actorId: string, orgId: string, salesOrderId: string, input: unknown) {
    void actorId
    void orgId
    void salesOrderId
    this.created.push(input)
    return this.createResult as never
  }
  async post(actorId: string, orgId: string, deliveryId: string) {
    void actorId
    void orgId
    void deliveryId
    return this.postResult as never
  }
  async listByOrder(actorId: string, orgId: string, salesOrderId: string) {
    void actorId
    void orgId
    void salesOrderId
    return this.listResult as never
  }
}

export class FakeInvoicePort implements InvoicePort {
  createResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "invoice-1",
      number: "INV-000001",
      status: "DRAFT",
      notes: null,
      salesOrderId: "server-order-1",
    },
    msg: "ok",
  })
  postResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "invoice-1",
      number: "INV-000001",
      status: "POSTED",
      notes: null,
      salesOrderId: "server-order-1",
    },
    msg: "ok",
  })
  listResult: Result<Record<string, unknown>[], string> = ok({ data: [], msg: "ok" })
  /** Default: not found, so the "invoice not posted yet" test stays green unless a test seeds a POSTED invoice. */
  getResult: Result<Record<string, unknown>, string> = fail({
    error: "SALES_INVOICE_NOT_FOUND",
    msg: "Sales invoice not found",
  })
  /** The `opts` each createFromDelivery call received — the quota tests assert `skipQuota: true` here. */
  createOpts: Array<{ skipQuota?: boolean } | undefined> = []

  async createFromDelivery(actorId: string, orgId: string, deliveryId: string, input: unknown, opts?: { skipQuota?: boolean }) {
    void actorId
    void orgId
    void deliveryId
    void input
    this.createOpts.push(opts)
    return this.createResult as never
  }
  async post(actorId: string, orgId: string, invoiceId: string) {
    void actorId
    void orgId
    void invoiceId
    return this.postResult as never
  }
  async listByOrder(actorId: string, orgId: string, salesOrderId: string, status?: string) {
    void actorId
    void orgId
    void salesOrderId
    void status
    return this.listResult as never
  }
  async get(actorId: string, orgId: string, invoiceId: string) {
    void actorId
    void orgId
    void invoiceId
    return this.getResult as never
  }
}

export class FakePaymentPort implements PaymentPort {
  createResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "payment-1",
      number: "CP-000001",
      status: "DRAFT",
    },
    msg: "ok",
  })
  postResult: Result<Record<string, unknown>, string> = ok({
    data: {
      id: "payment-1",
      number: "CP-000001",
      status: "POSTED",
    },
    msg: "ok",
  })

  /** The `opts` each create call received — the quota tests assert `skipQuota` only for payments that belong to an offline sale. */
  createOpts: Array<{ skipQuota?: boolean } | undefined> = []

  async create(actorId: string, orgId: string, input: unknown, opts?: { skipQuota?: boolean }) {
    void actorId
    void orgId
    void input
    this.createOpts.push(opts)
    return this.createResult as never
  }
  async post(actorId: string, orgId: string, paymentId: string) {
    void actorId
    void orgId
    void paymentId
    return this.postResult as never
  }
}

export class FakeStockPort implements StockPort {
  posted: unknown[] = []
  postResult: Result<Record<string, unknown>, string> = ok({
    data: { id: "movement-1", type: "sale" },
    msg: "ok",
  })

  async post(actorId: string | null, orgId: string, input: unknown, tx?: unknown) {
    void actorId
    void orgId
    void tx
    this.posted.push(input)
    return this.postResult as never
  }
}

/** Phase 3: fiscal-period port fake — close dates via `close(date)`; everything else is open. */
export class FakePeriodPort implements PeriodPort {
  closedDates = new Set<string>()
  close(date: string) {
    this.closedDates.add(date)
  }
  open(date: string) {
    this.closedDates.delete(date)
  }
  async assertOpen(orgId: string, date: string) {
    void orgId
    if (this.closedDates.has(date)) {
      return fail({
        error: "JOURNAL_ENTRY_PERIOD_CLOSED",
        msg: `${date} falls in a closed accounting period`,
      })
    }
    return ok({ data: undefined, msg: "Accounting period is open" })
  }
}

/**
 * POS-sale quota fake: records every consume call; `result` is
 * returned verbatim, so tests can prove over-limit acceptance
 * (ok + overLimit) and refusal (!ok). Default accepts.
 */
export class FakeQuotaPort implements QuotaPort {
  calls: { orgId: string; documentId: string; createdAt?: Date }[] = []
  result: ConsumeDocumentQuotaResult = {
    ok: true,
    duplicate: false,
    overLimit: false,
    used: 1,
  }

  async consume(_tx: Tx, input: { orgId: string; documentId: string; createdAt?: Date }) {
    this.calls.push({ ...input })
    return this.result
  }
}

export class FakeReferencePort implements ReferencePort {
  customerResult: Awaited<ReturnType<ReferencePort["assertActiveCustomer"]>> = {
    ok: true,
  }
  itemResult: Awaited<ReturnType<ReferencePort["assertItemExists"]>> = { ok: true }
  locationResult: Awaited<ReturnType<ReferencePort["assertWarehouseLocation"]>> = {
    ok: true,
  }

  async assertActiveCustomer(orgId: string, partyId: string) {
    void orgId
    void partyId
    return this.customerResult
  }
  async assertItemExists(orgId: string, itemId: string) {
    void orgId
    void itemId
    return this.itemResult
  }
  async assertWarehouseLocation(orgId: string, warehouseId: string, locationId?: string | null) {
    void orgId
    void warehouseId
    void locationId
    return this.locationResult
  }
}

// Re-exported so service specs can fail a port call with a domain code.
export const fakeDomainFailure = (error: string, msg?: string) =>
  fail({ error, msg: msg ?? error })
