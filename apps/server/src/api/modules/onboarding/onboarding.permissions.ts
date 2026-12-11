import type { PermissionKey } from "@avuny/contracts"

/**
 * Onboarding permission keys (HR 09, #473). Resource parts are kebab-case,
 * like leave ("list:hr-leave-request") and recruitment
 * ("list:hr-job-opening"); the registry resources are
 * hr_checklist_template / hr_checklist_instance / hr_final_settlement
 * (SPEC §5, NAV.md §2 items 18-19).
 * NAV.md and REGISTRY.md write the keys with underscores
 * (`list:hr_checklist_instance`); the code precedent wins (D-REC-3).
 *
 * Template items, instance items and handovers have no registry
 * resource and no separate permission surface (D-ONB-8, D-ONB-12):
 * their endpoints check the parent resource's key. Item
 * complete/skip/reopen, cancel and handover create/complete are
 * event-only actions in the registry (lead disqualify/reopen
 * precedent): their endpoints check `update:hr-checklist-instance`.
 * Settlement review / approve / post are grantable. Amounts are
 * sensitive (H7): `read_sensitive:hr-final-settlement` gates them;
 * every unmasked disclosure is logged as
 * `hr_final_settlement.sensitive_read` (#464).
 */
export const ONBOARDING_PERMISSIONS = {
  TEMPLATE_LIST: "list:hr-checklist-template",
  TEMPLATE_CREATE: "create:hr-checklist-template",
  TEMPLATE_READ: "read:hr-checklist-template",
  TEMPLATE_UPDATE: "update:hr-checklist-template",
  TEMPLATE_DELETE: "delete:hr-checklist-template",
  INSTANCE_LIST: "list:hr-checklist-instance",
  INSTANCE_CREATE: "create:hr-checklist-instance",
  INSTANCE_READ: "read:hr-checklist-instance",
  INSTANCE_UPDATE: "update:hr-checklist-instance",
  INSTANCE_DELETE: "delete:hr-checklist-instance",
  SETTLEMENT_LIST: "list:hr-final-settlement",
  SETTLEMENT_CREATE: "create:hr-final-settlement",
  SETTLEMENT_READ: "read:hr-final-settlement",
  SETTLEMENT_UPDATE: "update:hr-final-settlement",
  SETTLEMENT_DELETE: "delete:hr-final-settlement",
  SETTLEMENT_REVIEW: "review:hr-final-settlement",
  SETTLEMENT_APPROVE: "approve:hr-final-settlement",
  SETTLEMENT_POST: "post:hr-final-settlement",
  SETTLEMENT_READ_SENSITIVE: "read_sensitive:hr-final-settlement",
  SETTLEMENT_READ_ALL: "read_all:hr-final-settlement",
} as const satisfies Record<string, PermissionKey>
