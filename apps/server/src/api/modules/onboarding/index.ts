/**
 * Onboarding module barrel (HR 09, #473) — SERVER CORE stage.
 *
 * NOTE: the routes export (`onboardingRoutes`,
 * `createOnboardingRoutes` from `./hono-routes/index.js`) is NOT here
 * yet: the routes stage adds it once the 38 hono-route files land.
 * Nothing in this file imports the routes.
 */
export {
  OnboardingErrorCode,
  onboardingErrorsHttpMap,
} from "./onboarding.errors.js"
export { onboardingErrorMap } from "./onboarding.error-map.js"
export { ONBOARDING_PERMISSIONS } from "./onboarding.permissions.js"
export { createChecklistTemplateService } from "./checklist-template.service.js"
export { createChecklistInstanceService } from "./checklist-instance.service.js"
export { createFinalSettlementService } from "./final-settlement.service.js"
export { createChecklistTemplateRepository } from "./checklist-template.repository.js"
export { createChecklistTemplateItemRepository } from "./checklist-template.repository.js"
export { createChecklistInstanceRepository } from "./checklist-instance.repository.js"
export { createChecklistInstanceItemRepository } from "./checklist-instance.repository.js"
export { createAssetHandoverRepository } from "./checklist-instance.repository.js"
export { createFinalSettlementRepository } from "./final-settlement.repository.js"
export { createFinalSettlementLineRepository } from "./final-settlement.repository.js"
export { onboardingRules } from "./onboarding.rules.js"
export { canDisableOnboarding } from "./onboarding.can-disable.js"
export {
  checklistTemplateService,
  getChecklistTemplateService,
  checklistInstanceService,
  getChecklistInstanceService,
  finalSettlementService,
  getFinalSettlementService,
  checklistTemplateRepository,
  getChecklistTemplateRepository,
  checklistTemplateItemRepository,
  getChecklistTemplateItemRepository,
  checklistInstanceRepository,
  getChecklistInstanceRepository,
  checklistInstanceItemRepository,
  getChecklistInstanceItemRepository,
  assetHandoverRepository,
  getAssetHandoverRepository,
  finalSettlementRepository,
  getFinalSettlementRepository,
  finalSettlementLineRepository,
  getFinalSettlementLineRepository,
  getOnboardingCanDisable,
} from "./deps.js"
export {
  createFakeChecklistTemplateRepository,
  createFakeChecklistTemplateItemRepository,
  createFakeChecklistInstanceRepository,
  createFakeChecklistInstanceItemRepository,
  createFakeAssetHandoverRepository,
  createFakeFinalSettlementRepository,
  createFakeFinalSettlementLineRepository,
  createFakeOnboardingDeps,
  makeChecklistTemplateRow,
  makeChecklistTemplateItemRow,
  makeChecklistInstanceRow,
  makeChecklistInstanceItemRow,
  makeAssetHandoverRow,
  makeFinalSettlementRow,
  makeFinalSettlementLineRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeEmployeePort,
  FakeOrganizationPort,
  FakeSettlementSourcePort,
  FakeScopeResolver,
  FakeClock,
  ONBOARDING_TEST_NOW,
} from "./testing.js"
export type {
  ChecklistTemplateService,
  ChecklistInstanceService,
  FinalSettlementService,
  OnboardingServiceDeps,
  ChecklistTemplateRepository,
  ChecklistTemplateItemRepository,
  ChecklistInstanceRepository,
  ChecklistInstanceItemRepository,
  AssetHandoverRepository,
  FinalSettlementRepository,
  FinalSettlementLineRepository,
  PermissionChecker,
  ModuleGate,
  EmployeePort,
  OrganizationPort,
  SettlementSourcePort,
  OnboardingScope,
  OnboardingScopeResolver,
  Clock,
  CanDisableResult,
  CanDisableBlocker,
  ActivityLog,
  ActivityLogEntry,
} from "./onboarding.types.js"
export type { FakeOnboardingDeps, SpecResult } from "./testing.js"
export type {
  ChecklistTemplateListFilters,
  ChecklistTemplatePatch,
  ChecklistTemplateItemListFilters,
  ChecklistTemplateItemPatch,
} from "./checklist-template.repository.js"
export type {
  ChecklistInstanceListFilters,
  ChecklistInstancePatch,
  ChecklistInstanceRow,
  ChecklistInstanceItemListFilters,
  ChecklistInstanceItemPatch,
  ChecklistInstanceItemCounts,
  MyChecklistTaskFilters,
  MyChecklistTaskRow,
  AssetHandoverListFilters,
  AssetHandoverPatch,
} from "./checklist-instance.repository.js"
export type {
  FinalSettlementListFilters,
  FinalSettlementPatch,
  FinalSettlementLineListFilters,
  FinalSettlementLinePatch,
} from "./final-settlement.repository.js"
export type { SettlementTotals } from "./onboarding.mapper.js"
