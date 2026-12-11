import type {
  ApproveFinalSettlementInput,
  AssetHandoverDto,
  AssetHandoverOffsetListResponse,
  AssetHandoverStatus,
  ChecklistInstanceDto,
  ChecklistInstanceItemDto,
  ChecklistInstanceItemOffsetListResponse,
  ChecklistInstanceItemStatus,
  ChecklistInstanceOffsetListResponse,
  ChecklistInstanceStatus,
  ChecklistItemOwnerRole,
  ChecklistTemplateDto,
  ChecklistTemplateItemDto,
  ChecklistTemplateItemOffsetListResponse,
  ChecklistTemplateOffsetListResponse,
  ChecklistTemplateType,
  CompleteAssetHandoverInput,
  CompleteChecklistInstanceItemInput,
  CreateAssetHandoverInput,
  CreateChecklistInstanceInput,
  CreateChecklistTemplateInput,
  CreateChecklistTemplateItemInput,
  CreateFinalSettlementInput,
  CreateFinalSettlementLineInput,
  FinalSettlementDto,
  FinalSettlementLineDto,
  FinalSettlementLineKind,
  FinalSettlementLineOffsetListResponse,
  FinalSettlementLineSourceType,
  FinalSettlementListItemDto,
  FinalSettlementOffsetListResponse,
  FinalSettlementStatus,
  MyChecklistTaskDto,
  MyChecklistTasksResponse,
  PostFinalSettlementInput,
  ReopenChecklistInstanceItemInput,
  ReviewFinalSettlementInput,
  SkipChecklistInstanceItemInput,
  UpdateChecklistInstanceInput,
  UpdateChecklistTemplateInput,
  UpdateChecklistTemplateItemInput,
  UpdateFinalSettlementLineInput,
} from "@avuny/contracts/onboarding"
import {
  ASSET_HANDOVER_STATUSES,
  CHECKLIST_INSTANCE_ITEM_STATUSES,
  CHECKLIST_INSTANCE_STATUSES,
  CHECKLIST_ITEM_OWNER_ROLES,
  CHECKLIST_TEMPLATE_TYPES,
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
  FINAL_SETTLEMENT_STATUSES,
} from "@avuny/contracts/onboarding"

export type {
  ApproveFinalSettlementInput,
  AssetHandoverDto,
  AssetHandoverOffsetListResponse,
  AssetHandoverStatus,
  ChecklistInstanceDto,
  ChecklistInstanceItemDto,
  ChecklistInstanceItemOffsetListResponse,
  ChecklistInstanceItemStatus,
  ChecklistInstanceOffsetListResponse,
  ChecklistInstanceStatus,
  ChecklistItemOwnerRole,
  ChecklistTemplateDto,
  ChecklistTemplateItemDto,
  ChecklistTemplateItemOffsetListResponse,
  ChecklistTemplateOffsetListResponse,
  ChecklistTemplateType,
  CompleteAssetHandoverInput,
  CompleteChecklistInstanceItemInput,
  CreateAssetHandoverInput,
  CreateChecklistInstanceInput,
  CreateChecklistTemplateInput,
  CreateChecklistTemplateItemInput,
  CreateFinalSettlementInput,
  CreateFinalSettlementLineInput,
  FinalSettlementDto,
  FinalSettlementLineDto,
  FinalSettlementLineKind,
  FinalSettlementLineOffsetListResponse,
  FinalSettlementLineSourceType,
  FinalSettlementListItemDto,
  FinalSettlementOffsetListResponse,
  FinalSettlementStatus,
  MyChecklistTaskDto,
  MyChecklistTasksResponse,
  PostFinalSettlementInput,
  ReopenChecklistInstanceItemInput,
  ReviewFinalSettlementInput,
  SkipChecklistInstanceItemInput,
  UpdateChecklistInstanceInput,
  UpdateChecklistTemplateInput,
  UpdateChecklistTemplateItemInput,
  UpdateFinalSettlementLineInput,
}
export {
  ASSET_HANDOVER_STATUSES,
  CHECKLIST_INSTANCE_ITEM_STATUSES,
  CHECKLIST_INSTANCE_STATUSES,
  CHECKLIST_ITEM_OWNER_ROLES,
  CHECKLIST_TEMPLATE_TYPES,
  FINAL_SETTLEMENT_LINE_KINDS,
  FINAL_SETTLEMENT_LINE_SOURCE_TYPES,
  FINAL_SETTLEMENT_STATUSES,
}

// RECONCILED (Bot-007, 2026-12-10): every name above is the real
// `packages/contracts/src/onboarding` export (R1, branch
// bot-007/hr-onboarding, head 95dc1988) — contracts is the source of
// truth and the web never redefines a shape. The server carries the
// employee display name on the instance and settlement DTOs (fix round
// 5); template names still resolve client-side (`useTemplateNames` in
// `onboarding-api.ts`). Template items, instance items and asset
// handovers are nested rows with no registry resource of their own
// (D-ONB-8); settlement lines are proposals (D-ONB-1) whose money is
// reviewer-entered, never auto-valued (D-ONB-3); posting refuses until
// the accounting owner lands SALARIES_PAYABLE + the final_settlement
// event (D-ONB-2).

// UI-only types live here, never in the contracts.

/** List tab scope for templates: every template, or one type. */
export type ChecklistTemplateScope = "all" | ChecklistTemplateType

/** List tab scope for instances: every checklist, or one status. */
export type ChecklistInstanceScope = "all" | ChecklistInstanceStatus

/** List tab scope for settlements: every settlement, or one status. */
export type FinalSettlementScope = "all" | FinalSettlementStatus

/** List tab scope for my tasks: every task, or one item status. */
export type MyChecklistTaskScope = "all" | ChecklistInstanceItemStatus

/**
 * What the signed-in user may do with onboarding; used ONLY to show/hide
 * UI. Permission keys are hyphenated (D-REC-3). Item complete/skip/reopen,
 * cancel and handovers check `update:hr-checklist-instance` on the
 * server; settlement lines check `update:hr-final-settlement`. Amounts
 * are visible only with `read_sensitive:hr-final-settlement` (H7); the
 * server masks them otherwise.
 */
export interface OnboardingAbilities {
  canListTemplates: boolean
  canCreateTemplate: boolean
  canReadTemplate: boolean
  canUpdateTemplate: boolean
  canDeleteTemplate: boolean
  canListInstances: boolean
  canCreateInstance: boolean
  canReadInstance: boolean
  canUpdateInstance: boolean
  canDeleteInstance: boolean
  canCancelInstance: boolean
  canCompleteItem: boolean
  canSkipItem: boolean
  canReopenItem: boolean
  canCreateHandover: boolean
  canCompleteHandover: boolean
  canListSettlements: boolean
  canCreateSettlement: boolean
  canReadSettlement: boolean
  canUpdateSettlement: boolean
  canDeleteSettlement: boolean
  canReviewSettlement: boolean
  canApproveSettlement: boolean
  canPostSettlement: boolean
  canReadSensitiveSettlement: boolean
  canReadAllSettlements: boolean
}
