import { Link } from "@tanstack/react-router"

import { useModuleData } from "../../module-switch-module/module-api"
import type { ItemFormCopy } from "./item-form-types"

/**
 * #824: batch tracking is a choice only while Advanced Inventory is on. With the module off the item
 * is stored exactly as the caller asked, so the screen says why batches are not tracked here and
 * links the switch instead of leaving the user to guess.
 */
export function AdvancedInventoryOffNotice({
  orgId,
  copy,
}: {
  orgId: string
  copy: ItemFormCopy["advancedInventoryOff"]
}) {
  const { modules } = useModuleData(orgId)
  const module = modules.find((m) => m.key === "inventory_advanced")
  // No row yet (still loading, or the organization has no module list): say nothing rather than
  // claim the module is off.
  if (!module || module.state === "enabled") return null
  return (
    <p
      className="text-sm text-muted-foreground"
      data-testid="item-advanced-inventory-off"
    >
      {copy.text}{" "}
      <Link
        to="/organization/$orgId/settings/modules"
        params={{ orgId }}
        className="font-medium underline"
      >
        {copy.linkLabel}
      </Link>
    </p>
  )
}
