import { z } from "@avuny/zod"

/**
 * Back-office tax view (#1266, slice S1). Read only.
 *
 * The tenant API owns every tax write, and nothing here can create, edit, close or sign a rate.
 * A rate row carries no status of its own: the sign-off lives on the code (`status`, `signedOffBy`,
 * `signedOffAt`, `sourceRef`), so "unsigned draft" means the code is still DRAFT, and this view says
 * exactly that rather than inventing a per-rate flag.
 */

export const PlatformTaxErrorCode = {
  ORGANIZATION_NOT_FOUND: "ORGANIZATION_NOT_FOUND",
  TAX_CODE_NOT_FOUND: "TAX_CODE_NOT_FOUND",
} as const
export type PlatformTaxErrorCode =
  (typeof PlatformTaxErrorCode)[keyof typeof PlatformTaxErrorCode]

export const PlatformTaxCodeSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  kind: z.string(),
  direction: z.string(),
  behavior: z.string(),
  /** DRAFT or ACTIVE, from the code itself. A DRAFT code is what the screen calls unsigned. */
  status: z.string(),
  /** The legal reference for the code, when a person entered one. */
  sourceRef: z.string().nullable(),
  /** Null until a person signs the code off; the database refuses ACTIVE statutory codes without it. */
  signedOffBy: z.string().uuid().nullable(),
  signedOffAt: z.string().nullable(),
  /** Seeded rows carry a system key; hand-entered rows do not. */
  systemKey: z.string().nullable(),
  rateCount: z.number().int(),
})
export type PlatformTaxCode = z.infer<typeof PlatformTaxCodeSchema>

export const PlatformTaxRateSchema = z.object({
  id: z.string().uuid(),
  rateBps: z.number().int(),
  /** Inclusive first day. */
  effectiveFrom: z.string(),
  /** Exclusive last day; null means open ended. */
  effectiveTo: z.string().nullable(),
  /** The reason for this row, when the tenant entered one. */
  note: z.string().nullable(),
  createdAt: z.string(),
})
export type PlatformTaxRate = z.infer<typeof PlatformTaxRateSchema>

export const PlatformTaxCodeListSchema = z.object({
  items: z.array(PlatformTaxCodeSchema),
})
export type PlatformTaxCodeList = z.infer<typeof PlatformTaxCodeListSchema>

export const PlatformTaxRateListSchema = z.object({
  items: z.array(PlatformTaxRateSchema),
})
export type PlatformTaxRateList = z.infer<typeof PlatformTaxRateListSchema>
