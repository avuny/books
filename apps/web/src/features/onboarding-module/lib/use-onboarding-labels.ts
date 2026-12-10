import { useTranslation } from "react-i18next"

import type {
  AssetHandoverStatus,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistItemOwnerRole,
  ChecklistTemplateType,
  FinalSettlementLineKind,
  FinalSettlementLineSourceType,
  FinalSettlementStatus,
} from "../types.js"

export function useOnboardingLabels() {
  const { t } = useTranslation("onboarding")
  return {
    getChecklistTemplateTypeLabel: (type: ChecklistTemplateType) =>
      t(`labels.checklistTemplateTypes.${type}`),
    getChecklistItemOwnerRoleLabel: (role: ChecklistItemOwnerRole) =>
      t(`labels.checklistItemOwnerRoles.${role}`),
    getChecklistInstanceStatusLabel: (status: ChecklistInstanceStatus) =>
      t(`labels.checklistInstanceStatuses.${status}`),
    getChecklistInstanceItemStatusLabel: (
      status: ChecklistInstanceItemStatus,
    ) => t(`labels.checklistInstanceItemStatuses.${status}`),
    getAssetHandoverStatusLabel: (status: AssetHandoverStatus) =>
      t(`labels.assetHandoverStatuses.${status}`),
    getFinalSettlementStatusLabel: (status: FinalSettlementStatus) =>
      t(`labels.finalSettlementStatuses.${status}`),
    getFinalSettlementLineKindLabel: (kind: FinalSettlementLineKind) =>
      t(`labels.finalSettlementLineKinds.${kind}`),
    getFinalSettlementLineSourceTypeLabel: (
      sourceType: FinalSettlementLineSourceType,
    ) => t(`labels.finalSettlementLineSourceTypes.${sourceType}`),
    formatDate: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString()
    },
    formatDateTime: (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleString()
    },
    /** Money travels as a minor-unit string (H2); null means masked (H7). */
    formatMinorUnits: (amountMinor: string | null) => amountMinor ?? "—",
  }
}
