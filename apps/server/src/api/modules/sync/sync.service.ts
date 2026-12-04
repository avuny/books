import { RoleErrorCode, SYNC_SCHEMA_VERSION } from "@avuny/contracts"
import { config } from "../../config.js"
import {
  CustomerPaymentCapturePatchSchema,
  SalesInvoiceCapturePatchSchema,
  StockMovementCapturePatchSchema,
  SYNC_AUDIT_EVENTS,
  SyncErrorCode as Code,
  syncTranslationsEn,
  type BootstrapResponse,
  type ConfirmAttachmentRequest,
  type ConfirmAttachmentResponse,
  type MutationResult,
  type PostMutationsRequest,
  type PowerSyncTokenResponse,
  type PresignAttachmentRequest,
  type PresignAttachmentResponse,
  type PromoteCaptureResponse,
  type ReconciliationRunDto,
  type RecoverCaptureResponse,
  type ResolveConflictRequest,
  type ResolveConflictResponse,
  type SyncChange,
  type SyncConflict,
  type SyncHealthResponse,
  type SyncMutation,
} from "@avuny/contracts/sync"
import {
  CreateSalesOrderSchema,
  UpdateSalesOrderSchema,
} from "@avuny/contracts/sales-order"
import { fail, ok, type Result } from "@avuny/utils"
import { toSyncChangeDto, toSyncStatusDto } from "./sync.mapper.js"
import { SYNC_PERMISSIONS as P } from "./sync.permissions.js"
import { verifyAuditChain, appendChainEntry } from "./sync.audit-chain.js"
import { createAttachmentService } from "./sync.attachments.js"
import { issuePowerSyncToken } from "./sync.powersync.js"
import { createPromotionService } from "./sync.promotion.js"
import { runReconciliation } from "./sync.reconciliation.js"
import { syncRules } from "./sync.rules.js"
import type { SyncServiceDeps } from "./sync.types.js"

type SyncCode = Code | "ROLE_PERMISSION_DENIED"

const message = (code: Code) => syncTranslationsEn.errors[code]
const failWith = (code: Code) =>
  fail({ error: code, msg: message(code) })

/** The placeholder stored when a key is claimed, before the apply finishes. A replay that finds this placeholder re-runs the apply (the first attempt crashed mid-flight); a replay that finds a final result returns it as `duplicate`. */
const IN_FLIGHT_RESULT = (id: string): MutationResult => ({
  id,
  status: "failed",
  reasonCode: Code.SYNC_IDEMPOTENCY_IN_FLIGHT,
  reason: message(Code.SYNC_IDEMPOTENCY_IN_FLIGHT),
})

const failedResult = (
  mutation: SyncMutation,
  reasonCode: string,
  reason: string,
  serverVersion?: number
): MutationResult => ({
  id: mutation.id,
  status: "failed",
  ...(serverVersion !== undefined ? { serverVersion } : {}),
  reason,
  reasonCode,
})

export function createSyncService(deps: SyncServiceDeps) {
  const repo = deps.repository
  const promotion = createPromotionService({
    repository: repo,
    activityLog: deps.activityLog,
    salesOrders: deps.salesOrders,
    deliveries: deps.deliveries,
    invoices: deps.invoices,
    payments: deps.payments,
    stock: deps.stock,
    periods: deps.periods,
    quota: deps.quota,
  })
  const attachments = createAttachmentService({ repository: repo })

  const can = (actorId: string, action: (typeof P)[keyof typeof P], orgId: string) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: "You do not have permission to perform this action",
    })

  const audit = async (
    orgId: string,
    actorId: string,
    action: (typeof SYNC_AUDIT_EVENTS)[keyof typeof SYNC_AUDIT_EVENTS],
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => {
    await deps.activityLog.log({ orgId, actorId, action, resourceId, metadata })
    // Hash-chained audit log (Phase 3): secondary tamper-evidence
    // trail, best-effort — a chain failure never fails the operation
    // it audits. The activity log above stays the primary trail.
    try {
      await appendChainEntry(repo, {
        orgId,
        event: action,
        resourceId,
        payload: { actorId, ...(metadata ?? {}) },
      })
    } catch {
      // Swallowed by design (see sync.audit-chain.ts).
    }
  }

  /**
   * Apply one mutation and return its per-entry result. The caller
   * (postMutations) owns the batch loop and the claim; this runs
   * inside the claim transaction for captures, and delegates first for
   * sales orders (see the atomicity note on postMutations).
   */
  const applyMutation = async (
    actorId: string,
    orgId: string,
    mutation: SyncMutation
  ): Promise<MutationResult> => {
    const { entity, entityId, op } = mutation

    // ── protocol + writability (per-entry failures, never batch errors)
    if (!syncRules.isSupportedSchemaVersion(mutation.schemaVersion)) {
      return failedResult(
        mutation,
        Code.SYNC_UNSUPPORTED_SCHEMA_VERSION,
        message(Code.SYNC_UNSUPPORTED_SCHEMA_VERSION)
      )
    }
    if (!syncRules.isWritableEntity(entity)) {
      return failedResult(
        mutation,
        Code.SYNC_ENTITY_NOT_WRITABLE,
        message(Code.SYNC_ENTITY_NOT_WRITABLE)
      )
    }
    if (!syncRules.baseVersionIsValid(op, mutation.baseVersion)) {
      return failedResult(
        mutation,
        Code.SYNC_VALIDATION_FAILED,
        "baseVersion is required for updates and deletes and must be omitted for creates"
      )
    }

    // ── version check against the change feed (the single source of versions)
    const currentVersion = await repo.latestVersion(orgId, entity, entityId)
    if (op === "create" && currentVersion !== null) {
      return failedResult(
        mutation,
        Code.SYNC_VERSION_CONFLICT,
        "This record already exists on the server — send an update with the server version instead",
        currentVersion
      )
    }
    if (
      (op === "update" || op === "delete") &&
      !syncRules.baseVersionMatches(mutation.baseVersion, currentVersion)
    ) {
      if (currentVersion === null) {
        return failedResult(
          mutation,
          Code.SYNC_ENTITY_NOT_FOUND,
          message(Code.SYNC_ENTITY_NOT_FOUND)
        )
      }
      return failedResult(
        mutation,
        Code.SYNC_VERSION_CONFLICT,
        message(Code.SYNC_VERSION_CONFLICT),
        currentVersion
      )
    }
    const serverVersion = syncRules.nextServerVersion(currentVersion)

    // ── sales_order: delegate to the domain service (real DRAFT row)
    if (entity === "sales_order") {
      return applySalesOrder(actorId, orgId, mutation, serverVersion)
    }

    // ── captures: invoice draft / payment capture / stock movement
    return applyCapture(actorId, orgId, mutation, serverVersion)
  }

  const applySalesOrder = async (
    actorId: string,
    orgId: string,
    mutation: SyncMutation,
    serverVersion: number
  ): Promise<MutationResult> => {
    const { entityId, op } = mutation
    if (op === "create") {
      const parsed = CreateSalesOrderSchema.safeParse(mutation.patch)
      if (!parsed.success) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          parsed.error.issues.map((i) => i.message).join("; ")
        )
      }
      // Phase 2: the domain create runs INSIDE the same transaction
      // as the change_log write + idempotency finalisation (the tx
      // is threaded through the sales-order service's create, which
      // accepts an optional `opts: { tx }` — its helpers and
      // insertAggregate already accepted tx). A crash can no longer
      // leave a committed order whose mutation key was never
      // finalised, so a retry cannot create a SECOND order.
      //
      // The outcome is RETURNED from the transaction callback (the
      // house Outcome pattern): capturing it in outer `let`s and
      // reading them after the await does not typecheck under TS 6
      // — the captured variables narrow to never past the guards.
      const outcome = await repo.transaction(async (tx) => {
        const created = await deps.salesOrders.create(
          actorId,
          orgId,
          parsed.data,
          { tx }
        )
        if (!created.success) {
          return { ok: false as const, error: created.error, msg: created.msg }
        }
        const dto = created.data
        await repo.insertChange(
          {
            orgId,
            entity: "sales_order",
            entityId: dto.id,
            clientEntityId: entityId,
            serverEntityId: dto.id,
            op: "upsert",
            payload: dto as unknown as Record<string, unknown>,
            version: serverVersion,
            actorId,
            deviceId: mutation.deviceId ?? null,
          },
          tx
        )
        await repo.updateAppliedResult(
          orgId,
          mutation.id,
          appliedResult(mutation, serverVersion, {
            entity: "sales_order",
            id: dto.id,
            clientEntityId: entityId,
            status: dto.status,
            number: dto.number,
          }),
          tx
        )
        return { ok: true as const, dto }
      })
      if (!outcome.ok) {
        return failedResult(mutation, outcome.error, outcome.msg)
      }
      const dto = outcome.dto
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_APPLIED, dto.id, {
        entity: "sales_order",
        mutationId: mutation.id,
      })
      return appliedResult(mutation, serverVersion, {
        entity: "sales_order",
        id: dto.id,
        clientEntityId: entityId,
        status: dto.status,
        number: dto.number,
      })
    }

    // update / delete need the server id the phone's create produced.
    const serverId = await repo.resolveServerId(orgId, "sales_order", entityId)
    if (!serverId) {
      return failedResult(
        mutation,
        Code.SYNC_ENTITY_NOT_FOUND,
        "The offline sales order has not synced yet — sync its create first"
      )
    }
    if (op === "delete") {
      const deleted = await deps.salesOrders.delete(actorId, orgId, serverId)
      if (!deleted.success) {
        return failedResult(mutation, deleted.error, deleted.msg ?? deleted.error)
      }
      await repo.transaction(async (tx) => {
        const change = await repo.insertChange(
          {
            orgId,
            entity: "sales_order",
            entityId: serverId,
            clientEntityId: entityId,
            serverEntityId: serverId,
            op: "delete",
            payload: { id: serverId },
            version: serverVersion,
            actorId,
            deviceId: mutation.deviceId ?? null,
          },
          tx
        )
        await repo.insertTombstone(
          { orgId, entity: "sales_order", entityId: serverId, changeId: change.changeId },
          tx
        )
        await repo.updateAppliedResult(
          orgId,
          mutation.id,
          appliedResult(mutation, serverVersion, {
            entity: "sales_order",
            id: serverId,
            clientEntityId: entityId,
            status: "DELETED",
          }),
          tx
        )
      })
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_APPLIED, serverId, {
        entity: "sales_order",
        mutationId: mutation.id,
        op: "delete",
      })
      return appliedResult(mutation, serverVersion, {
        entity: "sales_order",
        id: serverId,
        clientEntityId: entityId,
        status: "DELETED",
      })
    }

    const parsed = UpdateSalesOrderSchema.safeParse(mutation.patch)
    if (!parsed.success) {
      return failedResult(
        mutation,
        Code.SYNC_VALIDATION_FAILED,
        parsed.error.issues.map((i) => i.message).join("; ")
      )
    }
    const updated = await deps.salesOrders.update(actorId, orgId, serverId, parsed.data)
    if (!updated.success) {
      return failedResult(mutation, updated.error, updated.msg ?? updated.error)
    }
    const dto = updated.data
    await repo.transaction(async (tx) => {
      await repo.insertChange(
        {
          orgId,
          entity: "sales_order",
          entityId: dto.id,
          clientEntityId: entityId,
          serverEntityId: dto.id,
          op: "upsert",
          payload: dto as unknown as Record<string, unknown>,
          version: serverVersion,
          actorId,
          deviceId: mutation.deviceId ?? null,
        },
        tx
      )
      await repo.updateAppliedResult(
        orgId,
        mutation.id,
        appliedResult(mutation, serverVersion, {
          entity: "sales_order",
          id: dto.id,
          clientEntityId: entityId,
          status: dto.status,
          number: dto.number,
        }),
        tx
      )
    })
    await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_APPLIED, dto.id, {
      entity: "sales_order",
      mutationId: mutation.id,
      op: "update",
    })
    return appliedResult(mutation, serverVersion, {
      entity: "sales_order",
      id: dto.id,
      clientEntityId: entityId,
      status: dto.status,
      number: dto.number,
    })
  }

  /**
   * Capture apply. Everything here — capture row + change_log + final
   * idempotency result — commits in ONE repository transaction (the
   * caller already claimed the key). No journal entry, no stock
   * deduction, no payment allocation, no invoice number: promotion to
   * a posted domain document is Phase 2.
   */
  const applyCapture = async (
    actorId: string,
    orgId: string,
    mutation: SyncMutation,
    serverVersion: number
  ): Promise<MutationResult> => {
    const { entity, entityId, op } = mutation

    // A delete voids the capture (tombstone + change_log delete).
    if (op === "delete") {
      const existing = await repo.findCapture(orgId, entity, entityId)
      if (!existing) {
        return failedResult(
          mutation,
          Code.SYNC_CAPTURE_NOT_FOUND,
          message(Code.SYNC_CAPTURE_NOT_FOUND)
        )
      }
      const result = appliedResult(mutation, serverVersion, {
        entity,
        id: existing.id,
        clientEntityId: entityId,
        status: "VOIDED",
      })
      await repo.transaction(async (tx) => {
        await repo.updateCaptureStatus(orgId, existing.id, "VOIDED", tx)
        const change = await repo.insertChange(
          {
            orgId,
            entity,
            entityId: existing.id,
            clientEntityId: entityId,
            serverEntityId: existing.id,
            op: "delete",
            payload: { id: existing.id },
            version: serverVersion,
            actorId,
            deviceId: mutation.deviceId ?? null,
          },
          tx
        )
        await repo.insertTombstone(
          { orgId, entity, entityId: existing.id, changeId: change.changeId },
          tx
        )
        await repo.updateAppliedResult(orgId, mutation.id, result, tx)
      })
      return result
    }

    if (op === "update") {
      // Captures are append-only records of a moment in time; an
      // offline edit is a NEW capture (new idempotency key), never an
      // overwrite of the captured price snapshot.
      return failedResult(
        mutation,
        Code.SYNC_VALIDATION_FAILED,
        "Captures cannot be updated — send a new capture (a new mutation id) instead"
      )
    }

    // ── create: validate the patch shape, then re-validate references
    const patch = mutation.patch as Record<string, unknown>
    const capturedAtRaw =
      (patch["capturedAt"] as string | undefined) ??
      mutation.clientTimestamp ??
      null
    const capturedAt = capturedAtRaw ? new Date(capturedAtRaw) : null

    if (entity === "sales_invoice") {
      const parsed = SalesInvoiceCapturePatchSchema.safeParse(patch)
      if (!parsed.success) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          parsed.error.issues.map((i) => i.message).join("; ")
        )
      }
      const customer = await deps.references.assertActiveCustomer(
        orgId,
        parsed.data.partyId
      )
      if (!customer.ok) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          `Customer check failed: ${customer.reason}`
        )
      }
      for (const line of parsed.data.lines) {
        const item = await deps.references.assertItemExists(orgId, line.itemId)
        if (!item.ok) {
          return failedResult(
            mutation,
            Code.SYNC_VALIDATION_FAILED,
            `Item ${line.itemId}: ${item.reason}`
          )
        }
        if (line.warehouseId) {
          const loc = await deps.references.assertWarehouseLocation(
            orgId,
            line.warehouseId,
            line.locationId ?? null
          )
          if (!loc.ok) {
            return failedResult(
              mutation,
              Code.SYNC_VALIDATION_FAILED,
              `Warehouse/location check failed: ${loc.reason}`
            )
          }
        }
      }
      // Validated: store the capture (never a posted invoice).
      return insertCaptureRow(actorId, orgId, mutation, serverVersion, patch, null)
    }

    if (entity === "customer_payment") {
      const parsed = CustomerPaymentCapturePatchSchema.safeParse(patch)
      if (!parsed.success) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          parsed.error.issues.map((i) => i.message).join("; ")
        )
      }
      // 72h hard expiry, checked at replay (not at capture time).
      const expiresAt = syncRules.computePaymentExpiry(capturedAt)
      if (syncRules.isPaymentExpired(expiresAt)) {
        const result = failedResult(
          mutation,
          Code.SYNC_PAYMENT_EXPIRED,
          message(Code.SYNC_PAYMENT_EXPIRED)
        )
        await repo.transaction(async (tx) => {
          const capture = await repo.insertCapture(
            {
              orgId,
              entity,
              entityId,
              status: "EXPIRED",
              payload: patch,
              expiresAt,
            },
            tx
          )
          await repo.updateAppliedResult(orgId, mutation.id, result, tx)
          void capture
        })
        await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CAPTURE_EXPIRED, entityId, {
          entity,
          mutationId: mutation.id,
        })
        return result
      }
      const customer = await deps.references.assertActiveCustomer(
        orgId,
        parsed.data.partyId
      )
      if (!customer.ok) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          `Customer check failed: ${customer.reason}`
        )
      }
      return insertCaptureRow(
        actorId,
        orgId,
        mutation,
        serverVersion,
        patch,
        expiresAt
      )
    }

    if (entity === "stock_movement") {
      const parsed = StockMovementCapturePatchSchema.safeParse(patch)
      if (!parsed.success) {
        return failedResult(
          mutation,
          Code.SYNC_VALIDATION_FAILED,
          parsed.error.issues.map((i) => i.message).join("; ")
        )
      }
      for (const line of parsed.data.lines) {
        const item = await deps.references.assertItemExists(orgId, line.itemId)
        if (!item.ok) {
          return failedResult(
            mutation,
            Code.SYNC_VALIDATION_FAILED,
            `Item ${line.itemId}: ${item.reason}`
          )
        }
        // Phase 3: every location the capture names is checked —
        // the legacy single location, and both sides of a transfer
        // line. (The stock engine re-checks them at promotion with
        // the posting gate; this is the existence check at replay.)
        const locations = [
          ...new Set(
            [line.locationId, line.fromLocationId, line.toLocationId].filter(
              (l): l is string => !!l
            )
          ),
        ]
        for (const locationId of locations.length ? locations : [null]) {
          const loc = await deps.references.assertWarehouseLocation(
            orgId,
            line.warehouseId,
            locationId
          )
          if (!loc.ok) {
            return failedResult(
              mutation,
              Code.SYNC_VALIDATION_FAILED,
              `Warehouse/location check failed: ${loc.reason}`
            )
          }
        }
      }
      // NOTE (Phase 1 gap): existence is validated here, but the
      // balance-level stock-availability re-check at replay
      // (on-hand minus reservations at replay time) is NOT done here —
      // it belongs to the Phase 2 promotion, which is what deducts
      // stock through the stock engine's locked-balance read. A
      // capture is therefore never a promise that stock exists.
      return insertCaptureRow(actorId, orgId, mutation, serverVersion, patch, null)
    }

    return failedResult(
      mutation,
      Code.SYNC_UNSUPPORTED_ENTITY,
      message(Code.SYNC_UNSUPPORTED_ENTITY)
    )
  }

  const insertCaptureRow = async (
    actorId: string,
    orgId: string,
    mutation: SyncMutation,
    serverVersion: number,
    patch: Record<string, unknown>,
    expiresAt: Date | null
  ): Promise<MutationResult> => {
    const { entity, entityId } = mutation
    let captureId = ""
    const result = await repo.transaction(async (tx) => {
      const capture = await repo.insertCapture(
        { orgId, entity, entityId, status: "CAPTURED", payload: patch, expiresAt },
        tx
      )
      captureId = capture.id
      await repo.insertChange(
        {
          orgId,
          entity,
          entityId: capture.id,
          clientEntityId: entityId,
          serverEntityId: capture.id,
          op: "upsert",
          payload: { ...patch, _captureId: capture.id, _captureStatus: "CAPTURED" },
          version: serverVersion,
          actorId,
          deviceId: mutation.deviceId ?? null,
        },
        tx
      )
      const r = appliedResult(mutation, serverVersion, {
        entity,
        id: capture.id,
        clientEntityId: entityId,
        status: "CAPTURED",
      })
      await repo.updateAppliedResult(orgId, mutation.id, r, tx)
      return r
    })
    await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_APPLIED, captureId, {
      entity,
      mutationId: mutation.id,
      capture: true,
    })
    return result
  }

  const appliedResult = (
    mutation: SyncMutation,
    serverVersion: number,
    serverEntity: MutationResult["serverEntity"]
  ): MutationResult => ({
    id: mutation.id,
    status: "applied",
    serverVersion,
    serverEntity,
  })

  /**
   * Load a conflict view for a mutation id. Null when the mutation
   * never version-conflicted: the stored result is the only record
   * of the conflict (its `_clientPatch` / `_entity` / `_entityId` /
   * `_baseVersion` / `_op` are written when a version-conflict
   * failure is stored in postMutations).
   */
  const loadConflict = async (
    orgId: string,
    mutationId: string
  ): Promise<SyncConflict | null> => {
    const stored = await repo.findApplied(orgId, mutationId)
    if (!stored) return null
    const result = stored.result as unknown as MutationResult & {
      _clientPatch?: Record<string, unknown>
      _entity?: SyncConflict["entity"]
      _entityId?: string
      _baseVersion?: number | null
      _resolution?: ResolveConflictResponse
    }
    if (
      result.reasonCode !== Code.SYNC_VERSION_CONFLICT &&
      !result._resolution
    ) {
      return null
    }
    if (!result._entity || !result._entityId) return null
    const serverVersion =
      result.serverVersion ??
      (await repo.latestVersion(orgId, result._entity, result._entityId)) ??
      0
    const serverId =
      (await repo.resolveServerId(orgId, result._entity, result._entityId)) ??
      result._entityId
    const change = await repo.findChangeByServerEntity(
      orgId,
      result._entity,
      serverId
    )
    const serverData = (change?.payload ?? {}) as Record<string, unknown>
    const clientPatch = result._clientPatch
    const changedFields = clientPatch
      ? Object.keys(clientPatch).filter(
          (key) =>
            JSON.stringify(clientPatch[key]) !== JSON.stringify(serverData[key])
        )
      : []
    return {
      mutationId,
      entity: result._entity,
      entityId: result._entityId,
      baseVersion: result._baseVersion ?? null,
      serverVersion,
      serverData,
      ...(clientPatch ? { clientPatch } : {}),
      changedFields,
      reasonCode: result.reasonCode ?? Code.SYNC_VERSION_CONFLICT,
      reason: result.reason ?? message(Code.SYNC_VERSION_CONFLICT),
      status: result._resolution ? "resolved" : "open",
    }
  }

  // The service object is a const (not a direct return) so methods
  // can call each other: resolveConflict re-applies a mutation
  // through postMutations, so the resolution IS an idempotent
  // mutation with its own claim.
  const service = {
    /**
     * POST /sync/mutations. One result per entry; the batch returns
     * 200 unless the caller may not push at all (403) or the batch
     * envelope itself is invalid (422, route-level).
     *
     * ATOMICITY (Phase 2 — fixed for create): the idempotency claim,
     * the sales-order create, the change_log write and the final
     * result commit in ONE transaction (the tx is threaded through
     * the sales-order service's create). A crash can no longer leave
     * a committed order whose key was never finalised. Update/delete
     * are NOT threaded (the domain service wraps them in its own
     * transaction): a retry re-applies the same update by server id,
     * or reports NOT_FOUND for an already-deleted row — both are
     * visible failures, never a second row. The Neon transaction
     * note in the repository applies throughout.
     */
    async postMutations(
      actorId: string,
      orgId: string,
      input: PostMutationsRequest,
      idempotencyKeyHeader?: string | null
    ): Promise<Result<{ results: MutationResult[] }, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      if (
        idempotencyKeyHeader &&
        input.mutations.length === 1 &&
        idempotencyKeyHeader !== input.mutations[0]?.id
      ) {
        return failWith(Code.SYNC_IDEMPOTENCY_CONFLICT)
      }

      const results: MutationResult[] = []
      // Sequential, in outbox order: a later entry may depend on an
      // earlier one in the same batch (invoice capture after its order
      // create), and a delete must never overtake its create.
      for (const mutation of input.mutations) {
        // Same key + different OPERATION → 422. A retry that refreshes
        // only clientTimestamp is the same operation, not a conflict.
        const hash = syncRules.payloadHash({
          entity: mutation.entity,
          entityId: mutation.entityId,
          op: mutation.op,
          patch: mutation.patch,
          baseVersion: mutation.baseVersion,
          schemaVersion: mutation.schemaVersion,
          deviceId: mutation.deviceId,
        })
        const existing = await repo.findApplied(orgId, mutation.id)
        if (existing) {
          const stored = existing.result as unknown as MutationResult
          if (existing.payloadHash !== hash) {
            results.push(
              failedResult(
                mutation,
                Code.SYNC_IDEMPOTENCY_CONFLICT,
                message(Code.SYNC_IDEMPOTENCY_CONFLICT)
              )
            )
            continue
          }
          if (stored.reasonCode === Code.SYNC_IDEMPOTENCY_IN_FLIGHT) {
            // First attempt crashed mid-flight: re-run the apply
            // below instead of returning the placeholder forever.
          } else {
            results.push({ ...stored, status: "duplicate" })
            await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_DUPLICATE, mutation.entityId, {
              mutationId: mutation.id,
            })
            continue
          }
        }

        // Claim the key (placeholder) in its own transaction so a
        // concurrent identical request loses the race and gets the
        // in-flight answer instead of applying twice.
        const claimed = await repo.transaction(async (tx) => {
          const row = await repo.claimApplied(
            {
              idempotencyKey: mutation.id,
              orgId,
              payloadHash: hash,
              result: IN_FLIGHT_RESULT(mutation.id) as unknown as Record<string, unknown>,
            },
            tx
          )
          return row
        })
        if (!claimed) {
          results.push(
            failedResult(
              mutation,
              Code.SYNC_IDEMPOTENCY_IN_FLIGHT,
              message(Code.SYNC_IDEMPOTENCY_IN_FLIGHT)
            )
          )
          continue
        }

        const result = await applyMutation(actorId, orgId, mutation)
        // Captures and sales-order applies already stored their final
        // result inside their own transaction; a failed validation
        // short-circuits before that, so store it here. A version
        // conflict also stores the phone's patch (under `_clientPatch`,
        // not part of the wire MutationResult) so GET /sync/conflicts
        // can show the field-level diff later — the server keeps no
        // other copy of the outbox entry.
        if (
          result.status === "failed" &&
          result.reasonCode !== Code.SYNC_IDEMPOTENCY_IN_FLIGHT
        ) {
          const stored = await repo.findApplied(orgId, mutation.id)
          const storedResult = stored?.result as unknown as MutationResult | undefined
          if (
            storedResult?.reasonCode === Code.SYNC_IDEMPOTENCY_IN_FLIGHT
          ) {
            const toStore =
              result.reasonCode === Code.SYNC_VERSION_CONFLICT
                ? {
                    ...result,
                    _clientPatch: mutation.patch,
                    _entity: mutation.entity,
                    _entityId: mutation.entityId,
                    _baseVersion: mutation.baseVersion ?? null,
                    _op: mutation.op,
                  }
                : result
            await repo.transaction(async (tx) => {
              await repo.updateAppliedResult(
                orgId,
                mutation.id,
                toStore as unknown as Record<string, unknown>,
                tx
              )
            })
            await audit(orgId, actorId, SYNC_AUDIT_EVENTS.MUTATION_FAILED, mutation.entityId, {
              mutationId: mutation.id,
              reasonCode: result.reasonCode,
            })
          }
        }
        results.push(result)
      }
      return ok({ data: { results }, msg: "Sync changes applied" })
    },

    /**
     * GET /sync/pull. Reads the change feed (never updated_at scans).
     * 410 when the checkpoint predates the oldest retained tombstone.
     */
    async pull(
      actorId: string,
      orgId: string,
      userId: string,
      deviceId: string | null,
      checkpoint: string | null | undefined,
      limit: number
    ): Promise<
      Result<
        {
          changes: SyncChange[]
          checkpoint: string
          hasMore: boolean
          syncWindowEnd: string
        },
        SyncCode
      >
    > {
      if (!(await can(actorId, P.PULL, orgId))) return forbidden()
      const parsed = syncRules.parseCheckpoint(checkpoint)
      if (!parsed.ok) return failWith(Code.SYNC_CHECKPOINT_INVALID)
      const oldestTombstone = await repo.oldestTombstoneChangeId(orgId)
      if (
        parsed.changeId !== null &&
        oldestTombstone !== null &&
        parsed.changeId < oldestTombstone
      ) {
        return failWith(Code.SYNC_CHECKPOINT_EXPIRED)
      }
      const rows = await repo.listChanges(orgId, parsed.changeId, limit)
      const hasMore = rows.length > limit
      const page = hasMore ? rows.slice(0, limit) : rows
      const lastChangeId =
        page.length > 0
          ? page[page.length - 1]!.changeId
          : (parsed.changeId ?? 0)
      const nextCheckpoint = syncRules.formatCheckpoint(lastChangeId)
      if (deviceId) {
        await repo.upsertSyncState(orgId, userId, deviceId, {
          // The position the device REPORTS (its last applied
          // checkpoint), not the position just pulled: the phone advances
          // its checkpoint only after durably applying these changes.
          lastCheckpoint: checkpoint ?? null,
          schemaVersion: SYNC_SCHEMA_VERSION,
        })
      }
      return ok({
        data: {
          changes: page.map(toSyncChangeDto),
          checkpoint: nextCheckpoint,
          hasMore,
          syncWindowEnd: new Date().toISOString(),
        },
        msg: "Sync changes retrieved",
      })
    },

    /**
     * GET /sync/status. pendingCount = server-side captures still
     * awaiting promotion (Phase 2). It is NOT the phone's outbox
     * size — the phone reports that itself.
     */
    async getStatus(
      actorId: string,
      orgId: string,
      userId: string,
      deviceId: string
    ): Promise<
      Result<
        {
          deviceId: string
          tenantId: string
          lastCheckpoint: string | null
          lastSyncAt: string | null
          pendingCount: number
          schemaVersion: number
          serverTime: string
        },
        SyncCode
      >
    > {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const [state, pendingCount] = await Promise.all([
        repo.getSyncState(orgId, userId, deviceId),
        repo.countPendingCaptures(orgId),
      ])
      return ok({
        data: toSyncStatusDto(state, {
          orgId,
          deviceId,
          pendingCount,
          schemaVersion: SYNC_SCHEMA_VERSION,
        }),
        msg: "Sync status retrieved",
      })
    },

    /**
     * POST /sync/captures/:captureId/promote. Explicit, per-capture
     * promotion (see sync.promotion.ts for the invoice / payment /
     * stock paths). A promotion failure is DATA, not an HTTP error:
     * the payload carries status FAILED + the domain reasonCode and
     * the capture stays FAILED (retryable) — only a missing capture
     * (404) or a forbidden caller (403) fails the call itself.
     */
    async promoteCapture(
      actorId: string,
      orgId: string,
      captureId: string
    ): Promise<Result<PromoteCaptureResponse, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      const result = await promotion.promoteCapture(actorId, orgId, captureId)
      if (!result.success) return result as Result<PromoteCaptureResponse, SyncCode>
      return ok({ data: result.data, msg: "Capture promotion processed" })
    },

    /**
     * GET /sync/bootstrap. Full snapshot for a new device, an
     * expired checkpoint (410 from pull), or a new scope. It is a
     * pull from the beginning — the same change_log rows, paged the
     * same way — plus per-entity counts and the pending-capture
     * count. It NEVER 410s: there is no checkpoint to expire. The
     * phone replaces its local store, then advances its checkpoint
     * only after durably applying the page (same rule as pull).
     * History older than the 90-day tombstone retention is not in
     * the feed; a device that needs older data is out of scope.
     */
    async bootstrap(
      actorId: string,
      orgId: string,
      userId: string,
      deviceId: string | null,
      cursor: string | null | undefined,
      limit: number
    ): Promise<Result<BootstrapResponse, SyncCode>> {
      if (!(await can(actorId, P.PULL, orgId))) return forbidden()
      const parsed = syncRules.parseCheckpoint(cursor)
      if (!parsed.ok) return failWith(Code.SYNC_CHECKPOINT_INVALID)
      const rows = await repo.listChanges(orgId, parsed.changeId, limit)
      const hasMore = rows.length > limit
      const page = hasMore ? rows.slice(0, limit) : rows
      const lastChangeId =
        page.length > 0
          ? page[page.length - 1]!.changeId
          : (parsed.changeId ?? 0)
      const nextCheckpoint = syncRules.formatCheckpoint(lastChangeId)
      const [counts, pendingCount] = await Promise.all([
        repo.countChangesByEntity(orgId),
        repo.countPendingCaptures(orgId),
      ])
      if (deviceId) {
        await repo.upsertSyncState(orgId, userId, deviceId, {
          lastCheckpoint: cursor ?? null,
          schemaVersion: SYNC_SCHEMA_VERSION,
        })
      }
      return ok({
        data: {
          changes: page.map(toSyncChangeDto),
          checkpoint: nextCheckpoint,
          hasMore,
          counts,
          pendingCount,
          schemaVersion: SYNC_SCHEMA_VERSION,
          serverTime: new Date().toISOString(),
        },
        msg: "Full sync snapshot retrieved",
      })
    },

    /**
     * GET /sync/conflicts/:mutationId. The stored failed result of a
     * version-conflicted mutation, with the server row, the phone's
     * patch (stored with the failure — the server keeps no other
     * copy of the outbox entry), the shallow field-level diff, and
     * the rule that fired. A resolved conflict is still readable
     * (status "resolved"); a mutation that never conflicted is 404.
     */
    async getConflict(
      actorId: string,
      orgId: string,
      mutationId: string
    ): Promise<Result<SyncConflict, SyncCode>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const found = await loadConflict(orgId, mutationId)
      if (!found) return failWith(Code.SYNC_CONFLICT_NOT_FOUND)
      return ok({ data: found, msg: "Sync conflict retrieved" })
    },

    /**
     * POST /sync/conflicts/:mutationId/resolve. The resolution is
     * itself an idempotent mutation: keepMine / merge re-apply
     * through postMutations with a new key (`resolutionId`) and
     * baseVersion = server version; keepTheirs accepts the server
     * row (no write). A replay with the same resolutionId returns
     * the stored outcome as `duplicate`.
     */
    async resolveConflict(
      actorId: string,
      orgId: string,
      mutationId: string,
      input: ResolveConflictRequest
    ): Promise<Result<ResolveConflictResponse, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      const conflict = await loadConflict(orgId, mutationId)
      if (!conflict) return failWith(Code.SYNC_CONFLICT_NOT_FOUND)
      const stored = await repo.findApplied(orgId, mutationId)
      const storedResult = stored?.result as unknown as
        | (MutationResult & {
            _resolution?: ResolveConflictResponse
          })
        | undefined
      const prior = storedResult?._resolution
      if (prior) {
        if (prior.resolutionId === input.resolutionId) {
          return ok({
            data: { ...prior, status: "duplicate" },
            msg: "Conflict resolution already applied",
          })
        }
        return failWith(Code.SYNC_CONFLICT_ALREADY_RESOLVED)
      }
      if (conflict.status === "resolved") {
        return failWith(Code.SYNC_CONFLICT_ALREADY_RESOLVED)
      }
      if (input.resolution === "merge" && !input.patch) {
        return failWith(Code.SYNC_VALIDATION_FAILED)
      }

      let outcome: ResolveConflictResponse
      if (input.resolution === "keepTheirs") {
        // No write: claim the resolution id so a replay returns the stored outcome.
        const hash = syncRules.payloadHash({
          mutationId,
          resolutionId: input.resolutionId,
          resolution: input.resolution,
        })
        const claimed = await repo.transaction(async (tx) => {
          const row = await repo.claimApplied(
            {
              idempotencyKey: input.resolutionId,
              orgId,
              payloadHash: hash,
              result: { resolution: "keepTheirs" } as unknown as Record<string, unknown>,
            },
            tx
          )
          return row
        })
        if (!claimed) {
          const existing = await repo.findApplied(orgId, input.resolutionId)
          const existingResult = existing?.result as unknown as
            | ResolveConflictResponse
            | undefined
          if (existingResult?.mutationId === mutationId) {
            return ok({
              data: { ...existingResult, status: "duplicate" },
              msg: "Conflict resolution already applied",
            })
          }
          return failWith(Code.SYNC_IDEMPOTENCY_IN_FLIGHT)
        }
        outcome = {
          mutationId,
          resolutionId: input.resolutionId,
          resolution: "keepTheirs",
          status: "resolved",
        }
        await repo.updateAppliedResult(
          orgId,
          input.resolutionId,
          outcome as unknown as Record<string, unknown>
        )
      } else {
        const clientPatch = (conflict.clientPatch ?? {}) as Record<string, unknown>
        const patch =
          input.resolution === "merge"
            ? { ...clientPatch, ...(input.patch ?? {}) }
            : clientPatch
        const originalOp =
          (storedResult as unknown as { _op?: string } | undefined)?._op ?? "update"
        const replay: SyncMutation = {
          id: input.resolutionId,
          entity: conflict.entity,
          entityId: conflict.entityId,
          op: originalOp === "create" ? "update" : (originalOp as SyncMutation["op"]),
          patch,
          baseVersion: conflict.serverVersion,
          schemaVersion: SYNC_SCHEMA_VERSION,
          clientTimestamp: new Date().toISOString(),
        }
        const applied = await service.postMutations(actorId, orgId, {
          mutations: [replay],
        })
        if (!applied.success) return applied as unknown as Result<ResolveConflictResponse, SyncCode>
        const result = applied.data.results[0]
        if (!result) return failWith(Code.SYNC_VALIDATION_FAILED)
        outcome = {
          mutationId,
          resolutionId: input.resolutionId,
          resolution: input.resolution,
          status: "resolved",
          result,
        }
      }

      // Mark the original mutation resolved (a later GET shows
      // status "resolved" instead of re-offering the conflict).
      await repo.transaction(async (tx) => {
        await repo.updateAppliedResult(
          orgId,
          mutationId,
          {
            ...(storedResult as unknown as Record<string, unknown>),
            _resolution: outcome,
          },
          tx
        )
      })
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.CONFLICT_RESOLVED, mutationId, {
        resolution: input.resolution,
        resolutionId: input.resolutionId,
      })
      return ok({ data: outcome, msg: "Sync conflict resolved" })
    },

    /**
     * POST /sync/attachments/:key/confirm (Phase 3). Verifies the
     * uploaded object in storage and links it to its parent record.
     * A presign that is never confirmed stays unreferenced and is
     * surfaced by GET /sync/health — confirm is what closes the loop.
     */
    async confirmAttachment(
      actorId: string,
      orgId: string,
      key: string,
      input: ConfirmAttachmentRequest
    ): Promise<Result<ConfirmAttachmentResponse, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      const result = await attachments.confirm(orgId, key, input)
      if (!result.success) return result
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.ATTACHMENT_CONFIRMED, result.data.attachment.id, {
        key,
        parentEntity: input.parentEntity,
        parentEntityId: input.parentEntityId,
      })
      return result
    },

    /**
     * POST /sync/captures/:captureId/recover (Phase 3). Clears a
     * stale promotion lease so the capture can be retried. A live
     * lease is refused with SYNC_PROMOTION_IN_FLIGHT; any other
     * status is returned unchanged.
     */
    async recoverCapture(
      actorId: string,
      orgId: string,
      captureId: string
    ): Promise<Result<RecoverCaptureResponse, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      return promotion.recoverCapture(actorId, orgId, captureId)
    },

    /**
     * GET /sync/health (Phase 3). Sync-health report for the tenant:
     * capture counts by status, stale promotion leases, pending /
     * failed captures, unconfirmed attachments, last sync per
     * device, the latest reconciliation run, and the hash-chained
     * audit log verdict. Read-only; nothing here mutates data.
     */
    async getSyncHealth(
      actorId: string,
      orgId: string
    ): Promise<Result<SyncHealthResponse, SyncCode>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const [byStatus, stale, unconfirmed, devices, lastRun, chain] =
        await Promise.all([
          repo.countCapturesByStatus(orgId),
          repo.listStalePromotingCaptures(orgId, 100),
          repo.countUnconfirmedAttachments(orgId),
          repo.listDevices(orgId),
          repo.latestReconciliationRun(orgId),
          verifyAuditChain(repo, orgId),
        ])
      const lastReconciliation: ReconciliationRunDto | null = lastRun
        ? {
            id: lastRun.id,
            orgId: lastRun.orgId,
            status: lastRun.status as ReconciliationRunDto["status"],
            findings: (lastRun.findings ?? []) as unknown as ReconciliationRunDto["findings"],
            counts: (lastRun.counts ?? {}) as unknown as Record<string, number>,
            startedAt: lastRun.startedAt.toISOString(),
            finishedAt: lastRun.finishedAt ? lastRun.finishedAt.toISOString() : null,
          }
        : null
      return ok({
        data: {
          tenantId: orgId,
          serverTime: new Date().toISOString(),
          capturesByStatus: byStatus,
          stalePromotingCount: stale.length,
          pendingCount: byStatus["CAPTURED"] ?? 0,
          failedCount: byStatus["FAILED"] ?? 0,
          unconfirmedAttachmentCount: unconfirmed,
          lastSyncPerDevice: devices.map((d) => ({
            deviceId: d.deviceId,
            userId: d.userId,
            lastCheckpoint: d.lastCheckpoint,
            lastSyncAt: d.lastSyncAt ? d.lastSyncAt.toISOString() : null,
          })),
          lastReconciliation,
          auditChainEntries: chain.entries,
          auditChainOk: chain.ok,
        },
        msg: "Sync health retrieved",
      })
    },

    /**
     * POST /sync/reconciliation/run (Phase 3). Runs the drift check
     * now (the daily job runs it on schedule). Read-only: findings
     * are flagged in sync_reconciliation_runs, never auto-corrected.
     */
    async runReconciliation(
      actorId: string,
      orgId: string
    ): Promise<Result<ReconciliationRunDto, SyncCode>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const result = await runReconciliation(repo, orgId)
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.RECONCILIATION_RUN, result.runId, {
        status: result.status,
        findings: result.findings.length,
      })
      // Return the stored run row (real started/finished times), not a re-stamped copy.
      const stored = await repo.latestReconciliationRun(orgId)
      if (!stored) {
        return fail({
          error: Code.SYNC_PROMOTION_FAILED,
          msg: "Reconciliation ran but its run row could not be read back",
        })
      }
      return ok({
        data: {
          id: stored.id,
          orgId: stored.orgId,
          status: stored.status as ReconciliationRunDto["status"],
          findings: (stored.findings ?? []) as unknown as ReconciliationRunDto["findings"],
          counts: (stored.counts ?? {}) as unknown as Record<string, number>,
          startedAt: stored.startedAt.toISOString(),
          finishedAt: stored.finishedAt ? stored.finishedAt.toISOString() : null,
        },
        msg: "Reconciliation completed",
      })
    },

    /**
     * GET /sync/powersync/token (Phase 3). Issues the JWT the phone
     * presents to PowerSync. Fails with
     * SYNC_POWERSYNC_NOT_CONFIGURED when the server has no signing
     * key — the phone then keeps using checkpoint pull. RS256 by
     * default (15-minute TTL); HS256 only behind the dev flags.
     * `powerSync` (test override) aside, the signing config comes
     * from the global server config — never from the request.
     * Membership is checked explicitly as well as via pull:sync:
     * the RBAC resolver already denies non-members, but the mint
     * must not rest on that internal property alone — a user who
     * is not an (active) member of this org gets 403 here.
     */
    async getPowerSyncToken(
      actorId: string,
      orgId: string,
      userId: string,
      deviceId: string | null
    ): Promise<Result<PowerSyncTokenResponse, SyncCode>> {
      if (!(await can(actorId, P.PULL, orgId))) return forbidden()
      if (deps.memberships && !(await deps.memberships.isMember(actorId, orgId))) {
        return forbidden()
      }
      const result = await issuePowerSyncToken(
        deps.powerSync ?? {
          privateKey: config.POWERSYNC_PRIVATE_KEY,
          privateKeyJwk: config.POWERSYNC_PRIVATE_KEY_JWK,
          kid: config.POWERSYNC_KID,
          audience: config.POWERSYNC_AUDIENCE,
          signingMode: config.POWERSYNC_SIGNING_MODE,
          tokenTtlSeconds: config.POWERSYNC_TOKEN_TTL_SECONDS,
          allowDevAuth: config.ALLOW_DEV_POWERSYNC_AUTH,
          endpoint: config.POWERSYNC_ENDPOINT,
        },
        { userId, orgId, deviceId }
      )
      if (!result.success) {
        return fail({ error: result.error, msg: result.msg })
      }
      return ok({ data: result.data, msg: "PowerSync token issued" })
    },

    /**
     * POST /sync/attachments/presign. Returns a short-lived
     * presigned PUT URL to S3-compatible storage. The file never
     * passes through the API; the server verified size / type /
     * tenant on presign and chose the tenant-scoped key.
     */
    async presignAttachment(
      actorId: string,
      orgId: string,
      input: PresignAttachmentRequest
    ): Promise<Result<PresignAttachmentResponse, SyncCode>> {
      if (!(await can(actorId, P.PUSH, orgId))) return forbidden()
      const result = await attachments.presign(orgId, input)
      if (!result.success) return result
      await audit(orgId, actorId, SYNC_AUDIT_EVENTS.ATTACHMENT_PRESIGNED, result.data.key, {
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      })
      return result
    },
  }

  return service
}

export type SyncService = ReturnType<typeof createSyncService>
