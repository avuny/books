import type { ErrorMeta } from "@avuny/utils"
import type { BillOfMaterialsErrorCode } from "@avuny/contracts"

export const billOfMaterialsErrorsHttpMap = {
  BOM_NOT_FOUND: { statusCode: 404, responseMessage: "Bill of materials not found" },
  BOM_CODE_TAKEN: { statusCode: 409, responseMessage: "A bill of materials with this code already exists" },
  BOM_OUTPUT_ITEM_INVALID: {
    statusCode: 422,
    responseMessage: "The output item must be active, inventory tracked and marked as assembled",
  },
  BOM_COMPONENT_INVALID: {
    statusCode: 422,
    responseMessage: "A component must be an active, inventory tracked item, and the unit must belong to the item",
  },
  BOM_COMPONENT_DUPLICATE: {
    statusCode: 422,
    responseMessage: "Each component item may appear only once in a bill of materials",
  },
  BOM_SELF_COMPONENT: { statusCode: 422, responseMessage: "An item cannot be a component of its own bill of materials" },
  BOM_CYCLE: { statusCode: 422, responseMessage: "This bill of materials creates a cycle" },
  BOM_TOO_MANY_LINES: { statusCode: 422, responseMessage: "A bill of materials can have at most 100 component lines" },
  BOM_NO_LINES: { statusCode: 422, responseMessage: "A bill of materials needs at least one component line" },
  BOM_COST_TYPE_INVALID: {
    statusCode: 422,
    responseMessage: "A cost line needs an active cost type, and the amount must equal quantity times rate when both are given",
  },
  BOM_SCRAP_INVALID: { statusCode: 422, responseMessage: "Scrap must be between 0 and 100 with up to 2 decimals" },
  BOM_IN_USE: {
    statusCode: 409,
    responseMessage: "This bill of materials is referenced by an assembly order. Deactivate it instead",
  },
  ITEM_HAS_ACTIVE_BOM: {
    statusCode: 409,
    responseMessage: "This item is the output of an active bill of materials. Deactivate that BOM first",
  },
} as const satisfies Record<BillOfMaterialsErrorCode, ErrorMeta>
