import { z } from "@avuny/zod"
import { PLATFORM_AUDIT_RESOURCES } from "./constants.js"
import {
  PAYMENT_PROVIDER_REFERENCE_FIELDS,
  SecretRefSchema,
  isCredentialLikeKey,
  isCredentialLikeValue,
} from "./payment-providers.js"

/** Platform audit log viewer (A7-01, PA-R6). Read only; the log is append-only in the database. */
export const PlatformAuditEventSchema = z.object({
  id: z.string().uuid(),
  occurredAt: z.string(),
  adminId: z.string().uuid().nullable(),
  /** Null for the bootstrap CLI and anonymous events such as a failed login for an unknown email. */
  adminEmail: z.string().nullable(),
  action: z.string(),
  resource: z.string(),
  resourceId: z.string().nullable(),
  /** Values under credential-looking keys are masked. */
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
})
export type PlatformAuditEvent = z.infer<typeof PlatformAuditEventSchema>

export const PlatformAuditListQuerySchema = z.object({
  resource: z.string().max(64).optional(),
  action: z.string().max(64).optional(),
  adminId: z.string().uuid().optional(),
  /** Page back in time: only events older than this ISO time (the previous page's `nextBefore`). */
  before: z.string().datetime().optional(),
  /** Inclusive lower bound on when the event happened. */
  from: z.string().datetime().optional(),
  /** Inclusive upper bound on when the event happened. */
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})
export type PlatformAuditListQuery = z.infer<
  typeof PlatformAuditListQuerySchema
>

export const PlatformAuditListSchema = z.object({
  items: z.array(PlatformAuditEventSchema),
  /** Pass as `before` for the next page; null when this is the last page. */
  nextBefore: z.string().nullable(),
})
export type PlatformAuditList = z.infer<typeof PlatformAuditListSchema>

/**
 * The list's filters without paging (A7-01b). `before` is a cursor, not a filter, so a download must
 * not take one: the export is the whole filtered range, not the page on screen.
 */
export const PlatformAuditExportQuerySchema = PlatformAuditListQuerySchema.omit({
  before: true,
  limit: true,
})
export type PlatformAuditExportQuery = z.infer<
  typeof PlatformAuditExportQuerySchema
>

/** CSV of the audit log with the same filters as the list (A7-01b, `export:platform-audit`). */
export const PlatformAuditExportSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  rowCount: z.number().int(),
  content: z.string(),
})
export type PlatformAuditExport = z.infer<typeof PlatformAuditExportSchema>

const MASK = "***"

/**
 * Values in a shape only a credential takes (provider keys, AWS key ids, JWTs, PEM blocks, GitHub
 * and bearer tokens). This is the audit writer's rule, kept in one place so the read path cannot
 * answer a different question than the write path did (#2236).
 */
export const AUDIT_SECRET_VALUE_PATTERN =
  /^(?:[sprk]k_(?:live|test)_|AKIA[0-9A-Z]{16}$|gh[pousr]_[A-Za-z0-9]{20,}$|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|Bearer\s+\S+$|-----BEGIN [A-Z ]*PRIVATE KEY-----)/

/**
 * A declared reference is shown only when it really is one: the contract's own `SecretRefSchema`
 * must accept it (environment-variable name, not a reserved platform name) and it must not be
 * credential-shaped. Both tests narrow; neither widens the masker on its own.
 */
export const isDeclaredSecretReference = (value: unknown): boolean =>
  typeof value === "string" &&
  SecretRefSchema.safeParse(value).success &&
  !AUDIT_SECRET_VALUE_PATTERN.test(value)

/**
 * The snapshot fields the audit reader may show as a declared reference, for one resource (#2236).
 * An unlisted resource gets no exemption at all: the read path never infers a reference from a key
 * name or from a value's shape on its own, which is the rule the write path already follows.
 */
export function auditReferenceFieldsFor(resource: string): readonly string[] {
  return resource === PLATFORM_AUDIT_RESOURCES.PAYMENT_PROVIDER
    ? PAYMENT_PROVIDER_REFERENCE_FIELDS
    : []
}

const AUDIT_MASK_MAX_DEPTH = 8

/**
 * The audit read path's masker (#2236). It asks the same questions `maskGatewayConfig` asks — a
 * credential-like key is masked, a credential-shaped string is masked wherever it sits — with one
 * exception: a field the write path declared as a reference keeps its value when that value is
 * still a valid reference. The declaration comes from the resource, never from the key name, so a
 * real credential under `apiKey` stays masked and an unrecognised resource gets no exemption.
 */
export function maskAuditPayload(
  value: unknown,
  referenceFields: readonly string[] = [],
  path: string[] = [],
  depth = 0
): unknown {
  if (depth > AUDIT_MASK_MAX_DEPTH) return MASK
  if (Array.isArray(value))
    return value.map((item, index) =>
      maskAuditPayload(item, referenceFields, [...path, String(index)], depth + 1)
    )
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => {
        const itemPath = [...path, key]
        if (referenceFields.includes(itemPath.join(".")))
          return [key, isDeclaredSecretReference(item) ? item : MASK]
        return [
          key,
          isCredentialLikeKey(key)
            ? MASK
            : maskAuditPayload(item, referenceFields, itemPath, depth + 1),
        ]
      })
    )
  }
  if (typeof value === "string") return isCredentialLikeValue(value) ? MASK : value
  return value
}
