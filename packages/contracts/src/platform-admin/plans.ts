import { z } from "@avuny/zod"

/**
 * Plan configurator contracts (A2-02/A2-03, PLATFORM-ADMIN-SPEC 4). A plan is edited as a draft
 * version and published; the catalog says which keys a plan can carry (PA-R8).
 */

export const PlatformPlanErrorCode = {
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  MODULE_NOT_FOUND: "MODULE_NOT_FOUND",
  DRAFT_EXISTS: "DRAFT_EXISTS",
  NO_DRAFT: "NO_DRAFT",
  VERSION_NOT_FOUND: "VERSION_NOT_FOUND",
  /** The draft fails PA-R8 to PA-R10; the validate route lists the problems. */
  PLAN_INVALID: "PLAN_INVALID",
} as const
export type PlatformPlanErrorCode =
  (typeof PlatformPlanErrorCode)[keyof typeof PlatformPlanErrorCode]

export const PlatformEntitlementValueSchema = z.union([
  z.boolean(),
  z.string().max(100),
  z.number().int().min(-1),
])

export const PlatformPlanEntrySchema = z.object({
  key: z.string().min(1).max(100),
  value: PlatformEntitlementValueSchema,
})
export type PlatformPlanEntry = z.infer<typeof PlatformPlanEntrySchema>

export const PlatformPlanListItemSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  tier: z.number().int(),
  isPublic: z.boolean(),
  isPurchasable: z.boolean(),
  publishedVersion: z.number().int().nullable(),
  hasDraft: z.boolean(),
})
export type PlatformPlanListItem = z.infer<typeof PlatformPlanListItemSchema>

/**
 * One price row on the draft (#1447): minor units, no runtime exchange (R19). The amount is data -
 * the owner decides what a plan costs - so this schema validates the shape and nothing else.
 */
export const PlatformPlanPriceSchema = z.object({
  currency: z.string().trim().length(3).toUpperCase(),
  interval: z.enum(["monthly", "yearly"]),
  amountMinor: z.number().int().min(0),
})
export type PlatformPlanPriceInput = z.infer<typeof PlatformPlanPriceSchema>

export const PlatformPlanPriceKeySchema = PlatformPlanPriceSchema.omit({
  amountMinor: true,
})

export const PlatformPlanVersionSchema = z.object({
  version: z.number().int(),
  status: z.string(),
  reason: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
})

export const PlatformPlanDetailSchema = PlatformPlanListItemSchema.extend({
  versions: z.array(PlatformPlanVersionSchema),
  published: z.array(PlatformPlanEntrySchema).nullable(),
  draft: z.array(PlatformPlanEntrySchema).nullable(),
  /**
   * Active prices of the published version and of the open draft (#2095). The editor has to read
   * what a plan costs before it can change it: without these a price screen would start empty and
   * re-send or drop rows it never saw.
   */
  publishedPrices: z.array(PlatformPlanPriceSchema).nullable(),
  draftPrices: z.array(PlatformPlanPriceSchema).nullable(),
})
export type PlatformPlanDetail = z.infer<typeof PlatformPlanDetailSchema>

export const PlatformCatalogSchema = z.object({
  modules: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      description: z.string(),
      defaultOn: z.boolean(),
      isActive: z.boolean(),
    })
  ),
  features: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      description: z.string(),
      valueType: z.string(),
      enumValues: z.array(z.string()),
      isActive: z.boolean(),
    })
  ),
  limits: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      description: z.string(),
      unit: z.string(),
      isActive: z.boolean(),
    })
  ),
})
export type PlatformCatalog = z.infer<typeof PlatformCatalogSchema>

/** Display name and description of a module as shown on pricing and locked-module cards (A3-02). Text only, never a permission. */
export const PlatformCatalogModuleParamsSchema = z.object({
  moduleKey: z.string().min(1).max(80),
})
export const PlatformUpdateCatalogModuleSchema = z.object({
  label: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300),
})
export type PlatformUpdateCatalogModule = z.infer<
  typeof PlatformUpdateCatalogModuleSchema
>
export const PlatformCatalogModuleSchema =
  PlatformCatalogSchema.shape.modules.element

/** Sets and removes entries and prices on the draft; opens the draft first when there is none. */
export const PlatformUpdateDraftSchema = z.object({
  set: z.array(PlatformPlanEntrySchema).max(500).default([]),
  remove: z.array(z.string().min(1).max(100)).max(500).default([]),
  setPrices: z.array(PlatformPlanPriceSchema).max(50).default([]),
  removePrices: z.array(PlatformPlanPriceKeySchema).max(50).default([]),
})
export type PlatformUpdateDraftInput = z.infer<typeof PlatformUpdateDraftSchema>

export const PlatformPlanIssueSchema = z.object({
  code: z.string(),
  key: z.string().optional(),
  message: z.string(),
})
export const PlatformPlanValidationSchema = z.object({
  issues: z.array(PlatformPlanIssueSchema),
})

export const PlatformPublishPlanSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  /** Move subscribers at once even when they lose something. Needs `publish_now` and a reason. */
  applyNow: z.boolean().optional(),
})
export const PlatformRollbackPlanSchema = z.object({
  version: z.number().int().min(1),
  reason: z.string().trim().max(500).optional(),
})
export const PlatformPublishedVersionSchema = z.object({
  version: z.number().int(),
  /** Subscribers moved to the new version now. */
  movedNow: z.number().int(),
  /** Subscribers that keep the old version until renewal. */
  waitingForRenewal: z.number().int(),
})

export const PlatformPlanImpactSchema = z.object({
  subscribers: z.number().int(),
  gainOnly: z.number().int(),
  losing: z.number().int(),
  unchanged: z.number().int(),
  changes: z.array(
    z.object({
      key: z.string(),
      kind: z.enum(["gain", "loss"]),
      before: PlatformEntitlementValueSchema,
      after: PlatformEntitlementValueSchema,
    })
  ),
})
export type PlatformPlanImpact = z.infer<typeof PlatformPlanImpactSchema>

/** The public pricing table as customers would see it (A2-05): published versions of public plans. */
export const PlatformPricingPreviewSchema = z.object({
  rows: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      group: z.enum(["module", "feature", "limit"]),
      valueType: z.string(),
      unit: z.string().nullable(),
    })
  ),
  plans: z.array(
    z.object({
      id: z.string().uuid(),
      code: z.string(),
      name: z.string(),
      tier: z.number().int(),
      trialDays: z.number().int(),
      isPurchasable: z.boolean(),
      version: z.number().int(),
      prices: z.array(
        z.object({
          currency: z.string(),
          interval: z.string(),
          amountMinor: z.number().int(),
        })
      ),
      entries: z.array(PlatformPlanEntrySchema),
    })
  ),
})
export type PlatformPricingPreview = z.infer<
  typeof PlatformPricingPreviewSchema
>

/** Read-only view of the code registry: tenant modules, actions, sidebar tree, platform permissions (A3-01). */
const LocalizedSchema = z.object({ en: z.string(), ar: z.string() })
export const PlatformRegistryViewSchema = z.object({
  groups: z.array(
    z.object({ key: z.string(), icon: z.string(), label: LocalizedSchema })
  ),
  modules: z.array(
    z.object({
      key: z.string(),
      product: z.string(),
      scopable: z.boolean(),
      /** Effective display name and description: admin override, else registry (section 6). */
      name: LocalizedSchema,
      description: LocalizedSchema,
      /** Which of the two comes from an override rather than the registry. */
      overridden: z.object({ name: z.boolean(), description: z.boolean() }),
      sidebar: z
        .object({
          group: z.string(),
          label: LocalizedSchema,
          icon: z.string(),
          path: z.string(),
        })
        .nullable(),
      actions: z.array(
        z.object({
          key: z.string(),
          grantable: z.boolean(),
          event: z.string().nullable(),
        })
      ),
    })
  ),
  platformModules: z.array(
    z.object({ key: z.string(), actions: z.array(z.string()) })
  ),
})
export type PlatformRegistryView = z.infer<typeof PlatformRegistryViewSchema>
