import {
  PAYMENT_METHOD_AUDIT_EVENTS,
  PaymentMethodErrorCode as E,
  RoleErrorCode,
  paymentMethodTranslationsEn,
  type CreatePaymentMethodBody,
  type PaymentMethodDto,
  type PaymentMethodPackEntry,
  type PermissionKey,
  type UpdatePaymentMethodBody,
} from "@avuny/contracts"
import type { DB, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { db as defaultDb } from "../../db.js"
import { toPaymentMethodDto } from "./payment-method.mapper.js"
import { PAYMENT_METHOD_PERMISSIONS as P } from "./payment-method.permissions.js"
import {
  createPaymentMethodResolver,
  type PaymentMethodResolution,
  type ResolvePaymentMethodInput,
} from "./payment-method.resolver.js"
import type { Code, PaymentMethodServiceDeps } from "./payment-method.types.js"

const message = (code: E) => paymentMethodTranslationsEn.errors[code]

/**
 * Payment-method catalogue service (F2, issue #670). No HTTP routes in this slice:
 * the service is the module's boundary for the resolver's consumers (source domains
 * call `resolveForPayment` through the module index) and for the catalogue
 * administration the settings routes will use later. Permission checks live here,
 * per the RBAC rule; the resolver itself is an internal operation and takes the
 * caller's connection so it composes with the caller's transaction.
 */
export function createPaymentMethodService(deps: PaymentMethodServiceDeps) {
  const repo = deps.repository

  const can = (actorId: string, action: PermissionKey, orgId: string, resourceId = orgId) =>
    deps.permissions.check({ userId: actorId }, action, { resourceId, orgId })

  const forbidden = () =>
    fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: "You do not have permission to perform this action",
    })

  const resolver = createPaymentMethodResolver({
    loadMethod: async (orgId, methodKey, conn) => repo.findOrgMethod(orgId, methodKey, conn),
  })

  return {
    /** Country-pack definitions an organisation may enable (packs suggest; the org enables). */
    async listDefinitions(
      actorId: string,
      orgId: string,
      countryCode?: string | null,
    ): Promise<Result<{ countryCode: string | null; methods: PaymentMethodPackEntry[] }, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listDefinitions(countryCode)
      return ok({
        data: {
          countryCode: countryCode ?? null,
          methods: rows.map((row) => ({
            methodKey: row.methodKey,
            family: row.family as PaymentMethodPackEntry["family"],
            direction: row.direction as PaymentMethodPackEntry["direction"],
            channels: row.channels as PaymentMethodPackEntry["channels"],
            labelEn: row.labelEn,
            labelAr: row.labelAr,
            referenceRequired: row.referenceRequired,
            confirmationPolicy:
              row.confirmationPolicy as PaymentMethodPackEntry["confirmationPolicy"],
            eligibleAccountKinds:
              row.eligibleAccountKinds as PaymentMethodPackEntry["eligibleAccountKinds"],
            legacyMethod: row.legacyMethod as PaymentMethodPackEntry["legacyMethod"],
            providerKey: row.providerKey,
          })),
        },
        msg: "Payment method definitions retrieved successfully",
      })
    },

    async listOrgMethods(
      actorId: string,
      orgId: string,
    ): Promise<Result<{ items: PaymentMethodDto[] }, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listOrgMethods(orgId)
      return ok({
        data: { items: rows.map(toPaymentMethodDto) },
        msg: "Payment methods retrieved successfully",
      })
    },

    async getOrgMethod(
      actorId: string,
      orgId: string,
      methodKey: string,
    ): Promise<Result<PaymentMethodDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const row = await repo.findOrgMethod(orgId, methodKey)
      if (!row) return fail({ error: E.PAYMENT_METHOD_NOT_FOUND, msg: message(E.PAYMENT_METHOD_NOT_FOUND) })
      return ok({ data: toPaymentMethodDto(row), msg: "Payment method retrieved successfully" })
    },

    /** Enable a pack-suggested method for this organisation (a copy the org then owns). */
    async enablePackMethod(
      actorId: string,
      orgId: string,
      input: { countryCode: string | null; methodKey: string },
    ): Promise<Result<PaymentMethodDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const definition = await repo.findDefinition(input.countryCode, input.methodKey)
      if (!definition || !definition.isActive) {
        return fail({ error: E.PAYMENT_METHOD_NOT_FOUND, msg: message(E.PAYMENT_METHOD_NOT_FOUND) })
      }
      const inserted = await repo.insertOrgMethod(orgId, {
        methodKey: definition.methodKey,
        countryCode: definition.countryCode,
        family: definition.family,
        direction: definition.direction,
        channels: definition.channels,
        labelEn: definition.labelEn,
        labelAr: definition.labelAr,
        referenceRequired: definition.referenceRequired,
        confirmationPolicy: definition.confirmationPolicy,
        eligibleAccountKinds: definition.eligibleAccountKinds,
        legacyMethod: definition.legacyMethod,
        providerKey: definition.providerKey,
        enabled: true,
        isCustom: false,
      })
      if (!inserted.ok) {
        return fail({ error: E.PAYMENT_METHOD_KEY_TAKEN, msg: message(E.PAYMENT_METHOD_KEY_TAKEN) })
      }
      await deps.activityLog.record({
        orgId,
        actorId,
        action: PAYMENT_METHOD_AUDIT_EVENTS.CREATED,
        resourceId: inserted.row.id,
        metadata: { methodKey: inserted.row.methodKey, source: "pack", countryCode: input.countryCode },
      })
      return ok({ data: toPaymentMethodDto(inserted.row), msg: "Payment method enabled successfully" })
    },

    /** Add an organisation-specific custom method (SPEC 2.6). */
    async addCustomMethod(
      actorId: string,
      orgId: string,
      input: CreatePaymentMethodBody,
    ): Promise<Result<PaymentMethodDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      const inserted = await repo.insertOrgMethod(orgId, {
        methodKey: input.methodKey,
        countryCode: input.countryCode ?? null,
        family: input.family,
        direction: input.direction,
        channels: [...input.channels],
        labelEn: input.labelEn,
        labelAr: input.labelAr,
        referenceRequired: input.referenceRequired ?? false,
        confirmationPolicy: input.confirmationPolicy ?? "manual",
        eligibleAccountKinds: [...input.eligibleAccountKinds],
        legacyMethod: input.legacyMethod ?? null,
        providerKey: input.providerKey ?? null,
        enabled: true,
        isCustom: true,
      })
      if (!inserted.ok) {
        return fail({ error: E.PAYMENT_METHOD_KEY_TAKEN, msg: message(E.PAYMENT_METHOD_KEY_TAKEN) })
      }
      await deps.activityLog.record({
        orgId,
        actorId,
        action: PAYMENT_METHOD_AUDIT_EVENTS.CREATED,
        resourceId: inserted.row.id,
        metadata: { methodKey: inserted.row.methodKey, source: "custom" },
      })
      return ok({ data: toPaymentMethodDto(inserted.row), msg: "Payment method created successfully" })
    },

    async updateOrgMethod(
      actorId: string,
      orgId: string,
      methodKey: string,
      input: UpdatePaymentMethodBody,
    ): Promise<Result<PaymentMethodDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      const { channels, eligibleAccountKinds, ...rest } = input
      const row = await repo.updateOrgMethod(orgId, methodKey, {
        ...rest,
        ...(channels !== undefined ? { channels: [...channels] } : {}),
        ...(eligibleAccountKinds !== undefined
          ? { eligibleAccountKinds: [...eligibleAccountKinds] }
          : {}),
      })
      if (!row) return fail({ error: E.PAYMENT_METHOD_NOT_FOUND, msg: message(E.PAYMENT_METHOD_NOT_FOUND) })
      await deps.activityLog.record({
        orgId,
        actorId,
        action:
          input.enabled === undefined
            ? PAYMENT_METHOD_AUDIT_EVENTS.UPDATED
            : input.enabled
              ? PAYMENT_METHOD_AUDIT_EVENTS.ENABLED
              : PAYMENT_METHOD_AUDIT_EVENTS.DISABLED,
        resourceId: row.id,
        metadata: { methodKey, changedFields: Object.keys(input) },
      })
      return ok({ data: toPaymentMethodDto(row), msg: "Payment method updated successfully" })
    },

    /**
     * The resolver source domains call (receipts, payments, POS, expenses…):
     * catalogue gates plus the F1 settlement-account leg, on the caller's
     * connection so it joins the caller's transaction. Internal operation —
     * the calling domain's own permissions gate its routes.
     */
    async resolveForPayment(
      orgId: string,
      input: ResolvePaymentMethodInput,
      conn: DB | Tx = defaultDb,
    ): Promise<PaymentMethodResolution> {
      return resolver.resolveForPayment(conn, orgId, input)
    },

    /** Historical read: a disabled method stays resolvable for snapshots (AC8). */
    async resolveMethodSnapshot(
      orgId: string,
      methodKey: string,
      conn: DB | Tx = defaultDb,
    ) {
      const row = await resolver.resolveMethodSnapshot(conn, orgId, methodKey)
      return row ? toPaymentMethodDto(row) : null
    },
  }
}

export type { PaymentMethodResolution, ResolvePaymentMethodInput }
