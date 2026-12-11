import { OnboardingErrorCode } from "@avuny/contracts/onboarding"
import type { ErrorMeta } from "@avuny/utils"

export { OnboardingErrorCode }

/**
 * HTTP metadata for every onboarding domain error. Statuses follow the
 * contracts error table (leave precedent): not-found is 404, module
 * disabled / scope denial / self-approval is 403, bad transition /
 * duplicate / referenced / recovery-over-balance / posting-unavailable
 * is 409, missing approval note / unavailable computed value is 422.
 *
 * HR_ONBOARDING_HAS_DRAFT_SETTLEMENTS / HR_ONBOARDING_HAS_OPEN_INSTANCES
 * are canDisable blocker codes, not HTTP errors: they carry no status
 * and have no entry here.
 *
 * R1 gap (flagged, not fixed here): the contracts error table lists
 * HR_FINAL_SETTLEMENT_LEAVE_VALUE_UNAVAILABLE and
 * HR_FINAL_SETTLEMENT_SALARY_UNAVAILABLE (422) for a computed leave /
 * salary value with no rate source — but no service path computes a
 * value today (all amounts are reviewer-entered, D-ONB-3), so no
 * service method returns them. They are mapped here for the future
 * computed-line path.
 */
export const checklistTemplateErrorsHttpMap = {
  HR_CHECKLIST_TEMPLATE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Checklist template not found",
  },
  HR_CHECKLIST_TEMPLATE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this checklist template action",
  },
  HR_CHECKLIST_TEMPLATE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Checklist templates are disabled for this organization",
  },
  HR_CHECKLIST_TEMPLATE_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This checklist template cannot change in its current state",
  },
  HR_CHECKLIST_TEMPLATE_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This checklist template still has instances and cannot be deleted",
  },
} as const satisfies Record<
  | "HR_CHECKLIST_TEMPLATE_NOT_FOUND"
  | "HR_CHECKLIST_TEMPLATE_FORBIDDEN"
  | "HR_CHECKLIST_TEMPLATE_MODULE_DISABLED"
  | "HR_CHECKLIST_TEMPLATE_INVALID_STATE"
  | "HR_CHECKLIST_TEMPLATE_REFERENCED",
  ErrorMeta
>

export const checklistTemplateItemErrorsHttpMap = {
  HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Checklist template item not found",
  },
  HR_CHECKLIST_TEMPLATE_ITEM_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this checklist template item action",
  },
  HR_CHECKLIST_TEMPLATE_ITEM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Checklist template items are disabled for this organization",
  },
  HR_CHECKLIST_TEMPLATE_ITEM_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This checklist template item cannot change in its current state",
  },
} as const satisfies Record<
  | "HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND"
  | "HR_CHECKLIST_TEMPLATE_ITEM_FORBIDDEN"
  | "HR_CHECKLIST_TEMPLATE_ITEM_MODULE_DISABLED"
  | "HR_CHECKLIST_TEMPLATE_ITEM_INVALID_STATE",
  ErrorMeta
>

export const checklistInstanceErrorsHttpMap = {
  HR_CHECKLIST_INSTANCE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Checklist instance not found",
  },
  HR_CHECKLIST_INSTANCE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this checklist instance action",
  },
  HR_CHECKLIST_INSTANCE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Checklist instances are disabled for this organization",
  },
  HR_CHECKLIST_INSTANCE_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This checklist instance cannot change in its current state",
  },
  HR_CHECKLIST_INSTANCE_DUPLICATE: {
    statusCode: 409,
    responseMessage:
      "An open checklist instance already exists for this employee and template",
  },
  HR_CHECKLIST_INSTANCE_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
} as const satisfies Record<
  | "HR_CHECKLIST_INSTANCE_NOT_FOUND"
  | "HR_CHECKLIST_INSTANCE_FORBIDDEN"
  | "HR_CHECKLIST_INSTANCE_MODULE_DISABLED"
  | "HR_CHECKLIST_INSTANCE_INVALID_STATE"
  | "HR_CHECKLIST_INSTANCE_DUPLICATE"
  | "HR_CHECKLIST_INSTANCE_EMPLOYEE_NOT_FOUND",
  ErrorMeta
>

export const checklistInstanceItemErrorsHttpMap = {
  HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Checklist instance item not found",
  },
  HR_CHECKLIST_INSTANCE_ITEM_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this checklist instance item action",
  },
  HR_CHECKLIST_INSTANCE_ITEM_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Checklist instance items are disabled for this organization",
  },
  HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This checklist instance item cannot change in its current state",
  },
} as const satisfies Record<
  | "HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND"
  | "HR_CHECKLIST_INSTANCE_ITEM_FORBIDDEN"
  | "HR_CHECKLIST_INSTANCE_ITEM_MODULE_DISABLED"
  | "HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE",
  ErrorMeta
>

export const assetHandoverErrorsHttpMap = {
  HR_ASSET_HANDOVER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Asset handover not found",
  },
  HR_ASSET_HANDOVER_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this asset handover action",
  },
  HR_ASSET_HANDOVER_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Asset handovers are disabled for this organization",
  },
  HR_ASSET_HANDOVER_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This asset handover cannot change in its current state",
  },
} as const satisfies Record<
  | "HR_ASSET_HANDOVER_NOT_FOUND"
  | "HR_ASSET_HANDOVER_FORBIDDEN"
  | "HR_ASSET_HANDOVER_MODULE_DISABLED"
  | "HR_ASSET_HANDOVER_INVALID_STATE",
  ErrorMeta
>

export const finalSettlementErrorsHttpMap = {
  HR_FINAL_SETTLEMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Final settlement not found",
  },
  HR_FINAL_SETTLEMENT_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this final settlement action",
  },
  HR_FINAL_SETTLEMENT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Final settlements are disabled for this organization",
  },
  HR_FINAL_SETTLEMENT_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This final settlement cannot change in its current state",
  },
  HR_FINAL_SETTLEMENT_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_FINAL_SETTLEMENT_LEAVE_VALUE_UNAVAILABLE: {
    statusCode: 422,
    responseMessage:
      "The unused leave value cannot be computed: no daily-rate source exists",
  },
  HR_FINAL_SETTLEMENT_SALARY_UNAVAILABLE: {
    statusCode: 422,
    responseMessage:
      "Salary to date cannot be computed: no salary or rule source exists",
  },
  HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE: {
    statusCode: 409,
    responseMessage:
      "The recovery exceeds the outstanding balance of its source",
  },
  HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED: {
    statusCode: 422,
    responseMessage:
      "An approval note is required while an unrecovered balance remains",
  },
  HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE: {
    statusCode: 409,
    responseMessage:
      "Final settlement posting is unavailable until the accounting owner lands SALARIES_PAYABLE and the final_settlement event",
  },
} as const satisfies Record<
  | "HR_FINAL_SETTLEMENT_NOT_FOUND"
  | "HR_FINAL_SETTLEMENT_FORBIDDEN"
  | "HR_FINAL_SETTLEMENT_MODULE_DISABLED"
  | "HR_FINAL_SETTLEMENT_INVALID_STATE"
  | "HR_FINAL_SETTLEMENT_EMPLOYEE_NOT_FOUND"
  | "HR_FINAL_SETTLEMENT_LEAVE_VALUE_UNAVAILABLE"
  | "HR_FINAL_SETTLEMENT_SALARY_UNAVAILABLE"
  | "HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE"
  | "HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED"
  | "HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE",
  ErrorMeta
>

export const finalSettlementLineErrorsHttpMap = {
  HR_FINAL_SETTLEMENT_LINE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Final settlement line not found",
  },
  HR_FINAL_SETTLEMENT_LINE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this final settlement line action",
  },
  HR_FINAL_SETTLEMENT_LINE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage:
      "Final settlement lines are disabled for this organization",
  },
  HR_FINAL_SETTLEMENT_LINE_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This final settlement line cannot change in its current state",
  },
  HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "The cited source does not exist in this organization",
  },
} as const satisfies Record<
  | "HR_FINAL_SETTLEMENT_LINE_NOT_FOUND"
  | "HR_FINAL_SETTLEMENT_LINE_FORBIDDEN"
  | "HR_FINAL_SETTLEMENT_LINE_MODULE_DISABLED"
  | "HR_FINAL_SETTLEMENT_LINE_INVALID_STATE"
  | "HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND",
  ErrorMeta
>

export const onboardingErrorsHttpMap = {
  HR_ONBOARDING_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Onboarding is disabled for this organization",
  },
} as const satisfies Record<"HR_ONBOARDING_MODULE_DISABLED", ErrorMeta>
