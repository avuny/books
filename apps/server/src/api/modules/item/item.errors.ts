import { ItemErrorCode } from "@avuny/contracts"
import type { ErrorMeta } from "@avuny/utils"

export { ItemErrorCode }

export const itemErrorsHttpMap = {
  ITEM_NOT_FOUND: { statusCode: 404, responseMessage: "Item not found" },
  ITEM_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have access to this item",
  },
  ITEM_NAME_TAKEN: { statusCode: 409, responseMessage: "An item with this name already exists" },
  ITEM_SKU_EXISTS: { statusCode: 409, responseMessage: "An item with this SKU already exists" },
  ITEM_BARCODE_EXISTS: {
    statusCode: 409,
    responseMessage: "An item with this barcode already exists",
  },
  ITEM_CATEGORY_INVALID: {
    statusCode: 422,
    responseMessage: "Choose an active category from this organization",
  },
  ITEM_TAX_CLASS_INVALID: {
    statusCode: 422,
    responseMessage: "Choose a tax class from this organization",
  },
  ITEM_UNIT_INVALID: { statusCode: 422, responseMessage: "Choose an active base unit" },
  ITEM_UNIT_COLLECTION_INVALID: {
    statusCode: 422,
    responseMessage: "The selected unit collection does not exist",
  },
  ITEM_UNIT_COLLECTION_SINGLE_ITEM: {
    statusCode: 422,
    responseMessage:
      "That unit collection belongs to a single-unit item. Pick the item's unit instead",
  },
  ITEM_BATCH_REQUIRES_TRACKING: {
    statusCode: 422,
    responseMessage: "Batch tracking requires inventory tracking",
  },
  ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY: {
    statusCode: 422,
    responseMessage:
      "Batch tracking always follows inventory tracking for stocked items",
  },
  ITEM_EXPIRY_REQUIRES_BATCH_AND_TRACKING: {
    statusCode: 422,
    responseMessage: "Expiry tracking requires both inventory tracking and batch tracking",
  },
  ITEM_OPENING_STOCK_NOT_TRACKED: {
    statusCode: 422,
    responseMessage: "Opening stock needs an inventory-tracked item",
  },
  ITEM_OPENING_STOCK_BATCH_REQUIRED: {
    statusCode: 422,
    responseMessage: "Opening stock requires a batch for batch-tracked items",
  },
  ITEM_OPENING_STOCK_BATCH_NOT_TRACKED: {
    statusCode: 422,
    responseMessage: "Opening stock cannot have a batch for non-batch-tracked items",
  },
  ITEM_UNIT_PRICE_UNIT_INVALID: {
    statusCode: 422,
    responseMessage: "Unit prices can only be set for other units of the item's unit collection",
  },
  ITEM_OPENING_STOCK_UNIT_INVALID: {
    statusCode: 422,
    responseMessage: "The opening stock unit must belong to the item's unit collection",
  },
  ITEM_OPENING_STOCK_FAILED: {
    statusCode: 422,
    responseMessage: "Failed to record opening stock",
  },
  ITEM_OPENING_STOCK_LOCATION_HAS_MOVEMENTS: {
    statusCode: 422,
    responseMessage: "The item already has stock movements at this location",
  },
  ITEM_EXPIRY_DATE_REQUIRED: {
    statusCode: 422,
    responseMessage: "Expiry date is required for expiry-tracked items",
  },
  ITEM_VALUATION_METHOD_NOT_READY: {
    statusCode: 422,
    responseMessage: "Weighted average costing is not available yet. Use FIFO.",
  },
  ITEM_LOCKED_FIELD: {
    statusCode: 409,
    responseMessage: "These settings cannot change after the item has stock movements",
  },
  ITEM_UNIT_MODE_LOCKED: {
    statusCode: 409,
    responseMessage: "The unit mode and unit of an item cannot change. Use a unit migration instead",
  },
  ITEM_BASE_UNIT_LOCKED: {
    statusCode: 409,
    responseMessage: "The base unit cannot change because the item has transactions",
  },
  ITEM_HAS_HISTORY: {
    statusCode: 409,
    responseMessage: "This item has stock history. Deactivate it instead of deleting it",
  },
  ITEM_UNIT_MIGRATION_BLOCKED: {
    statusCode: 409,
    responseMessage: "This item cannot be migrated yet. The blockers are listed on the preview",
  },
  ITEM_UNIT_MIGRATION_PREVIEW_STALE: {
    statusCode: 409,
    responseMessage: "The item changed after the preview. Run the preview again and confirm the new numbers",
  },
  ITEM_UNIT_MIGRATION_PREVIEW_INVALID: {
    statusCode: 409,
    responseMessage: "This preview is no longer valid. Run the preview again",
  },
  ITEM_UNIT_MIGRATION_FACTOR_LOCKED: {
    statusCode: 422,
    responseMessage:
      "That unit's conversion factor comes from the target collection and cannot be set by the request",
  },
} as const satisfies Record<ItemErrorCode, ErrorMeta>
