import { asc, eq } from "@avuny/db"
import { paymentProviders, type DB, type PlatformAdmin } from "@avuny/db"
import {
  PAYMENT_PROVIDER_REFERENCE_FIELDS,
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUDIT_RESOURCES,
  PaymentProviderErrorCode as Code,
  maskGatewayConfig,
  type CreatePaymentProvider,
  type PaymentProvider,
  type PaymentProviderList,
  type UpdatePaymentProvider,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

type R<T> = Result<T>

/** Answers whether a named Worker secret exists. Never returns the value (PA-R11). */
export type SecretPresence = (name: string) => boolean
const envSecretPresence: SecretPresence = (name) =>
  typeof process !== "undefined" && Boolean(process.env?.[name])

type Row = typeof paymentProviders.$inferSelect

const toDto = (r: Row, has: SecretPresence): PaymentProvider => ({
  id: r.id,
  code: r.code,
  name: r.name,
  environment: r.environment as "test" | "live",
  isEnabled: r.isEnabled,
  sort: r.sort,
  countries: r.countries,
  currencies: r.currencies,
  secretRef: r.secretRef,
  secretStatus: r.secretRef && has(r.secretRef) ? "configured" : "missing",
  // Credential-like keys are refused on write; masking also covers any row written before that rule.
  config: maskGatewayConfig(r.config) as Record<string, unknown>,
  updatedAt: r.updatedAt.toISOString(),
})

/**
 * Audit snapshots carry settings only, never a secret value. `config` is included with credential-like
 * values masked, so a config change leaves a before and after record.
 *
 * `secretRef` is the reference the admin wired, and `refStatus` is whether that name resolved at the
 * moment of the write (#2226). `refStatus` is named for the fact rather than for the secret on purpose:
 * the masker masks any key whose name names a credential, and a field called `secretStatus` was masked
 * to `***` by that rule - a defect found by running the masker, not by reading the diff.
 *
 * The two are separate facts on purpose: what an admin did does not change when a variable is set or
 * unset later, so presence is recorded beside the reference rather than used to decide whether the
 * reference may be recorded at all. The disclosure itself is declared by
 * `referenceFields` at the write sites below, and the audit writer still requires the contract's
 * `SecretRefSchema` to accept the value and the credential-shape test to reject it.
 */
const snapshot = (r: Row, has: SecretPresence) => ({
  code: r.code,
  environment: r.environment,
  isEnabled: r.isEnabled,
  sort: r.sort,
  countries: r.countries,
  currencies: r.currencies,
  secretRef: r.secretRef,
  refStatus: r.secretRef && has(r.secretRef) ? "configured" : "missing",
  config: maskGatewayConfig(r.config),
})

export async function listPaymentProviders(
  db: DB,
  has: SecretPresence = envSecretPresence
): Promise<R<PaymentProviderList>> {
  const rows = await db
    .select()
    .from(paymentProviders)
    .orderBy(
      asc(paymentProviders.sort),
      asc(paymentProviders.code),
      asc(paymentProviders.environment)
    )
  return ok({ data: { items: rows.map((r) => toDto(r, has)) } })
}

export async function createPaymentProvider(
  db: DB,
  admin: PlatformAdmin,
  input: CreatePaymentProvider,
  ctx: RequestContext,
  has: SecretPresence = envSecretPresence
): Promise<R<PaymentProvider>> {
  const out = await db.transaction(async (tx) => {
    const existing = await tx
      .select({ environment: paymentProviders.environment })
      .from(paymentProviders)
      .where(eq(paymentProviders.code, input.code))
    if (existing.some((e) => e.environment === input.environment))
      return Code.PROVIDER_EXISTS
    const [row] = await tx
      .insert(paymentProviders)
      .values({ ...input, isEnabled: false, updatedBy: admin.id })
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_CREATED,
      resource: PLATFORM_AUDIT_RESOURCES.PAYMENT_PROVIDER,
      resourceId: row!.id,
      after: snapshot(row!, has),
      // `secretRef` is an environment-variable name the contract validated on the way in
      // and the database check repeats (#2226). Declared here, where its origin is known,
      // rather than inferred by the generic masker from the key name or the value's shape.
      referenceFields: [...PAYMENT_PROVIDER_REFERENCE_FIELDS],
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  if (typeof out === "string") return fail({ error: out, msg: out })
  return ok({ data: toDto(out, has) })
}

export async function updatePaymentProvider(
  db: DB,
  admin: PlatformAdmin,
  providerId: string,
  input: UpdatePaymentProvider,
  ctx: RequestContext,
  has: SecretPresence = envSecretPresence
): Promise<R<PaymentProvider>> {
  const out = await db.transaction(async (tx) => {
    const [before] = await tx
      .select()
      .from(paymentProviders)
      .where(eq(paymentProviders.id, providerId))
      .for("update")
    if (!before) return Code.PROVIDER_NOT_FOUND
    const { reason, ...patch } = input
    const [row] = await tx
      .update(paymentProviders)
      .set({ ...patch, updatedBy: admin.id, updatedAt: new Date() })
      .where(eq(paymentProviders.id, providerId))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.PAYMENT_PROVIDER_UPDATED,
      resource: PLATFORM_AUDIT_RESOURCES.PAYMENT_PROVIDER,
      resourceId: providerId,
      before: snapshot(before, has),
      after: { ...snapshot(row!, has), reason: reason ?? null },
      referenceFields: [...PAYMENT_PROVIDER_REFERENCE_FIELDS],
      ipAddress: ctx.ipAddress,
    })
    return row!
  })
  if (typeof out === "string") return fail({ error: out, msg: out })
  return ok({ data: toDto(out, has) })
}
