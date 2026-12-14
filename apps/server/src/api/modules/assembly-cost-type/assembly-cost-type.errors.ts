import type { ErrorMeta } from "@avuny/utils"
import type { AssemblyCostTypeErrorCode } from "@avuny/contracts"

export const assemblyCostTypeErrorsHttpMap = {
  ASSEMBLY_COST_TYPE_NOT_FOUND: { statusCode: 404, responseMessage: "Assembly cost type not found" },
  ASSEMBLY_COST_TYPE_NAME_TAKEN: {
    statusCode: 409,
    responseMessage: "An assembly cost type with this name already exists",
  },
  ASSEMBLY_COST_TYPE_IN_USE: {
    statusCode: 409,
    responseMessage: "This cost type is used by a bill of materials or an assembly order. Deactivate it instead.",
  },
  ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED: {
    statusCode: 409,
    responseMessage: "The default cost types cannot be deleted. Rename or deactivate them instead.",
  },
  ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID: {
    statusCode: 422,
    responseMessage: "The expense account must be an active, postable expense account of this organization",
  },
} as const satisfies Record<AssemblyCostTypeErrorCode, ErrorMeta>
