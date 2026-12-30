import type { PermissionKey } from "@avuny/contracts"

/**
 * Route guards for the tax module (docs/modules/tax/REGISTRY.md). `signoff:tax-code` is the
 * statutory sign-off permission (D-TAX-3, T13): separate from every write, never held by a bot.
 */
export const TAX_PERMISSIONS = {
  CODE_LIST: "list:tax-code",
  CODE_CREATE: "create:tax-code",
  CODE_READ: "read:tax-code",
  CODE_UPDATE: "update:tax-code",
  CODE_DELETE: "delete:tax-code",
  CODE_SIGNOFF: "signoff:tax-code",
  RATE_LIST: "list:tax-rate",
  RATE_CREATE: "create:tax-rate",
  RATE_DELETE: "delete:tax-rate",
  GROUP_LIST: "list:tax-group",
  GROUP_CREATE: "create:tax-group",
  GROUP_READ: "read:tax-group",
  GROUP_UPDATE: "update:tax-group",
  GROUP_DELETE: "delete:tax-group",
  CLASS_LIST: "list:tax-class",
  CLASS_CREATE: "create:tax-class",
  CLASS_UPDATE: "update:tax-class",
  CLASS_DELETE: "delete:tax-class",
  RULE_LIST: "list:tax-rule",
  RULE_CREATE: "create:tax-rule",
  RULE_UPDATE: "update:tax-rule",
  RULE_DELETE: "delete:tax-rule",
  PARTY_PROFILE_LIST: "list:tax-party-profile",
  PARTY_PROFILE_READ: "read:tax-party-profile",
  PARTY_PROFILE_UPDATE: "update:tax-party-profile",
  PARTY_PROFILE_DELETE: "delete:tax-party-profile",
  POLICY_READ: "read:tax-policy",
  POLICY_UPDATE: "update:tax-policy",
  REPORT_READ: "read:tax-report",
} as const satisfies Record<string, PermissionKey>
