import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { OnboardingAbilities } from "../types.js"

/**
 * Pure permission derivation for the onboarding UI. Hiding is cosmetic
 * only; the server enforces every onboarding permission. Keys are
 * hyphenated (D-REC-3). Item complete/skip/reopen, cancel and handovers
 * are checked as `update:hr-checklist-instance` by the server
 * (endpoints.md); settlement lines are checked as
 * `update:hr-final-settlement`.
 */
export function deriveOnboardingAbilities(
  snapshot: PermissionSnapshot,
): OnboardingAbilities {
  const canUpdateInstance = hasPermission(
    snapshot,
    "update:hr-checklist-instance",
  )
  return {
    canListTemplates: hasPermission(snapshot, "list:hr-checklist-template"),
    canCreateTemplate: hasPermission(
      snapshot,
      "create:hr-checklist-template",
    ),
    canReadTemplate: hasPermission(snapshot, "read:hr-checklist-template"),
    canUpdateTemplate: hasPermission(
      snapshot,
      "update:hr-checklist-template",
    ),
    canDeleteTemplate: hasPermission(
      snapshot,
      "delete:hr-checklist-template",
    ),
    canListInstances: hasPermission(snapshot, "list:hr-checklist-instance"),
    canCreateInstance: hasPermission(
      snapshot,
      "create:hr-checklist-instance",
    ),
    canReadInstance: hasPermission(snapshot, "read:hr-checklist-instance"),
    canUpdateInstance,
    canDeleteInstance: hasPermission(
      snapshot,
      "delete:hr-checklist-instance",
    ),
    canCancelInstance: canUpdateInstance,
    canCompleteItem: canUpdateInstance,
    canSkipItem: canUpdateInstance,
    canReopenItem: canUpdateInstance,
    canCreateHandover: canUpdateInstance,
    canCompleteHandover: canUpdateInstance,
    canListSettlements: hasPermission(
      snapshot,
      "list:hr-final-settlement",
    ),
    canCreateSettlement: hasPermission(
      snapshot,
      "create:hr-final-settlement",
    ),
    canReadSettlement: hasPermission(snapshot, "read:hr-final-settlement"),
    canUpdateSettlement: hasPermission(
      snapshot,
      "update:hr-final-settlement",
    ),
    canDeleteSettlement: hasPermission(
      snapshot,
      "delete:hr-final-settlement",
    ),
    canReviewSettlement: hasPermission(
      snapshot,
      "review:hr-final-settlement",
    ),
    canApproveSettlement: hasPermission(
      snapshot,
      "approve:hr-final-settlement",
    ),
    canPostSettlement: hasPermission(snapshot, "post:hr-final-settlement"),
    canReadSensitiveSettlement: hasPermission(
      snapshot,
      "read_sensitive:hr-final-settlement",
    ),
    canReadAllSettlements: hasPermission(
      snapshot,
      "read_all:hr-final-settlement",
    ),
  }
}
