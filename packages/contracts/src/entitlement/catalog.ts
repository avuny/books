import { DOCUMENT_QUOTA_TYPES } from "./document-quotas.js"
import {
  PRODUCT_MODULES,
  PRODUCT_MODULE_KEYS,
} from "../modules/product-modules.js"

/**
 * The entitlement catalog as defined in code (PLATFORM-ADMIN-SPEC 4.1). The seed syncs it into the
 * `catalog_*` tables. Keys are added here only together with the code that enforces them (SPEC 2.4,
 * R7). `ENTITLEMENT_FEATURE_CATALOG` holds the features that are enforced; `ENTITLEMENT_LIMIT_CATALOG` holds the limits that are enforced. What a plan includes, and the values of
 * features and limits per plan, are data configured in the admin app, not listed here.
 */

export interface CatalogModuleDefinition {
  /** `module.<key>` */
  key: string
  moduleKey: string
  label: string
  /** Where the module is enforced (route group, middleware), for the admin matrix. */
  enforcedBy: string | null
  defaultOn: boolean
  showLocked: boolean
  sort: number
}

export interface CatalogFeatureDefinition {
  /** `feature.<name>` */
  key: string
  label: string
  valueType: "boolean" | "enum"
  /** Ordered, lowest first. Required for `enum`. */
  enumValues?: readonly string[]
  defaultValue: boolean | string
  enforcedBy: string | null
  sort: number
}

export interface CatalogLimitDefinition {
  /** `limit.<name>` */
  key: string
  label: string
  unit: string
  scope?: string | null
  /** -1 = unlimited, except for finite-only limits (FINITE_ONLY_LIMIT_KEYS), whose default is 0. */
  defaultValue: number
  enforcedBy: string | null
  sort: number
}

export const ENTITLEMENT_MODULE_CATALOG: readonly CatalogModuleDefinition[] =
  PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable).map(
    (k, i) => ({
      key: `module.${k}`,
      moduleKey: k,
      label: PRODUCT_MODULES[k].label.en,
      enforcedBy: null,
      defaultOn: PRODUCT_MODULES[k].defaultOn,
      showLocked: PRODUCT_MODULES[k].showLocked,
      sort: (i + 1) * 10,
    })
  )

export const ENTITLEMENT_FEATURE_CATALOG: readonly CatalogFeatureDefinition[] =
  [
    {
      key: "feature.multi_unit",
      label: "Multiple units of measure",
      valueType: "boolean",
      defaultValue: true,
      enforcedBy: "unit-collection",
      sort: 10,
    },
    {
      key: "feature.payment_accounts",
      label: "Cash & bank accounts",
      valueType: "boolean",
      defaultValue: false,
      enforcedBy: "payment-account",
      sort: 20,
    },
    {
      key: "feature.multi_warehouse",
      label: "Multiple warehouses",
      valueType: "boolean",
      defaultValue: false,
      enforcedBy: "warehouse create route",
      sort: 30,
    },
    {
      key: "feature.attachments",
      label: "File attachments",
      valueType: "boolean",
      defaultValue: true,
      enforcedBy: "attachment upload route",
      sort: 40,
    },
    {
      key: "feature.custom_roles",
      label: "Custom roles",
      valueType: "boolean",
      defaultValue: false,
      enforcedBy: "role create and update",
      sort: 50,
    },
  ]

/** Features that start off for an entitled organization until the owner switches them on (needs setup first). */
export const OPT_IN_FEATURES: readonly string[] = [
  "feature.payment_accounts",
  "feature.multi_warehouse",
]
export const ENTITLEMENT_LIMIT_CATALOG: readonly CatalogLimitDefinition[] = [
  {
    key: "limit.users",
    label: "Users",
    unit: "users",
    scope: "organization",
    defaultValue: -1,
    enforcedBy: "organization-user, organization-invitation",
    sort: 10,
  },
  {
    key: "limit.orgs_per_user",
    label: "Organizations per user",
    unit: "organizations",
    scope: "user",
    defaultValue: -1,
    enforcedBy: "organization",
    sort: 20,
  },
  {
    key: "limit.storage_bytes",
    label: "Storage",
    unit: "bytes",
    scope: "organization",
    defaultValue: 0,
    enforcedBy: "attachment upload route (usage counters)",
    sort: 40,
  },
  {
    key: "limit.attachment_max_bytes",
    label: "Largest attachment",
    unit: "bytes",
    scope: "organization",
    defaultValue: 0,
    enforcedBy: "attachment upload route",
    sort: 50,
  },
  ...DOCUMENT_QUOTA_TYPES.filter((t) => t.enforced).map((t, i) => ({
    key: t.key,
    label: t.label,
    unit: "documents",
    scope: "organization",
    defaultValue: 0,
    enforcedBy: "document quota service (ledger, monthly)",
    sort: 100 + i * 10,
  })),
]
