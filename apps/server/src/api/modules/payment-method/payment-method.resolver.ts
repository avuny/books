import type { DB, OrganizationPaymentMethod, Tx } from "@avuny/db"
import {
  paymentMethodIneligibilityReason,
  resolveLegacyMethod,
  PaymentMethodErrorCode,
  type PaymentMethodChannel,
  type PaymentMethodMovement,
} from "@avuny/contracts"
import {
  resolveDefaultPaymentAccount,
  validateExplicitPaymentAccount,
  type PaymentAccountResolution,
  type PaymentChannel,
  type ResolvedPaymentAccount,
} from "../payment-account/index.js"

/**
 * The F2 payment-method resolver (issue #670): the method leg of settlement
 * resolution, composed with — never copied from — the F1 payment-account boundary.
 *
 * Given an organisation's catalogue method and a concrete movement, it answers two
 * questions: may this method be used (enabled, direction, channel — the pure rules
 * in @avuny/contracts), and which settlement account serves it (the F1 boundary:
 * an explicit account validated, or the direction default). The boundary speaks
 * the legacy two-value method world, so the account leg runs on the method's
 * configured legacy projection (see contracts `resolveLegacyMethod`): a method
 * with no projection is refused for account resolution rather than silently
 * treated as bank (SPEC 5.1). Its catalogue facts still resolve — the refusal is
 * only about the legacy account leg, and catalogue-native account resolution by
 * eligible kinds arrives with the generalised settlement resolution (SPEC 5.1).
 *
 * Historical reads use `resolveMethodSnapshot`: no enabled/direction/channel gate,
 * because a disabled or changed method must stay readable on old documents
 * (SPEC 5.2, AC8).
 */

export interface ResolvePaymentMethodInput {
  methodKey: string
  movement: PaymentMethodMovement
  channel: PaymentMethodChannel
  /** Explicit ledger account id chosen by the caller, when one is named. */
  accountId?: string
  /** F1 boundary channel for the account leg; `card_clearing` is the POS card path. */
  settlementChannel?: PaymentChannel
}

export type PaymentMethodResolution =
  | {
      ok: true
      method: OrganizationPaymentMethod
      legacyMethod: "cash" | "bank"
      /** Null when no default serves this method and the caller falls back to the legacy CASH/BANK posting mapping, exactly as in F1. */
      account: ResolvedPaymentAccount | null
    }
  | {
      ok: false
      error: PaymentMethodErrorCode
      /** The F1 boundary's refusal, when the account leg produced it. */
      boundaryReason?: Extract<PaymentAccountResolution, { ok: false }>["reason"]
    }

type BoundaryReason = Extract<PaymentAccountResolution, { ok: false }>["reason"]

const fail = (
  error: PaymentMethodErrorCode,
  boundaryReason?: BoundaryReason,
): PaymentMethodResolution => ({ ok: false, error, boundaryReason })

export function createPaymentMethodResolver(deps: {
  loadMethod: (
    orgId: string,
    methodKey: string,
    conn: DB | Tx,
  ) => Promise<OrganizationPaymentMethod | null>
}) {
  return {
    /** Resolve a method for NEW use: catalogue gates first, then the F1 account leg. */
    async resolveForPayment(
      conn: DB | Tx,
      orgId: string,
      input: ResolvePaymentMethodInput,
    ): Promise<PaymentMethodResolution> {
      const method = await deps.loadMethod(orgId, input.methodKey, conn)
      if (!method) return fail(PaymentMethodErrorCode.PAYMENT_METHOD_NOT_FOUND)

      const reason = paymentMethodIneligibilityReason(
        {
          enabled: method.enabled,
          direction: method.direction as "in" | "out" | "both",
          channels: method.channels as PaymentMethodChannel[],
          legacyMethod: method.legacyMethod as "cash" | "bank" | null,
        },
        { movement: input.movement, channel: input.channel },
      )
      if (reason) return fail(reason)

      const projection = resolveLegacyMethod({
        legacyMethod: method.legacyMethod as "cash" | "bank" | null,
      })
      if (!projection.ok) return fail(projection.code)
      const legacyMethod = projection.legacyMethod

      const eligibleKinds = method.eligibleAccountKinds
      if (input.accountId) {
        const resolved = await validateExplicitPaymentAccount(conn, orgId, {
          accountId: input.accountId,
          method: legacyMethod,
          channel: input.settlementChannel ?? "standard",
        })
        if (!resolved.ok) {
          return fail(
            PaymentMethodErrorCode.PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE,
            resolved.reason,
          )
        }
        if (!eligibleKinds.includes(resolved.account.kind)) {
          return fail(PaymentMethodErrorCode.PAYMENT_METHOD_ACCOUNT_KIND_INELIGIBLE)
        }
        return { ok: true, method, legacyMethod, account: resolved.account }
      }

      const fallback = await resolveDefaultPaymentAccount(conn, orgId, {
        direction: input.movement === "in" ? "receipt" : "payment",
        method: legacyMethod,
      })
      const account =
        fallback && eligibleKinds.includes(fallback.kind) ? fallback : null
      return { ok: true, method, legacyMethod, account }
    },

    /**
     * Resolve a method for a HISTORICAL document: the stored key plus the display
     * snapshot the document itself carries. The catalogue row is returned as it
     * stands today (possibly disabled); no new-use gate is applied.
     */
    async resolveMethodSnapshot(
      conn: DB | Tx,
      orgId: string,
      methodKey: string,
    ): Promise<OrganizationPaymentMethod | null> {
      return deps.loadMethod(orgId, methodKey, conn)
    },
  }
}

export type PaymentMethodResolver = ReturnType<typeof createPaymentMethodResolver>
