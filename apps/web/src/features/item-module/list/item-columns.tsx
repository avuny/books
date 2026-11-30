import type { ColumnDef } from "@tanstack/react-table"

import { formatQuantity } from "@/lib/format-quantity"
import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ItemStatusBadge, ItemTrackingBadges } from "../components"
import type { ItemListItemDto } from "../types"

export type ItemColumnsCopy = {
  name: string
  sku: string
  category: string
  baseUnit: string
  tracking: string
  status: string
  availableStock: string
  actions: string
  activeLabel: string
  inactiveLabel: string
  trackedLabel: string
  untrackedLabel: string
  batchLabel: string
  /** aria-label of the row menu button. */
  actionsFor: (itemName: string) => string
  /** "Kilogram (kg)" */
  unitLabel: (unit: { name: string; symbol: string }) => string
}

type ItemColumnsOptions = {
  copy: ItemColumnsCopy
  getActions: (item: ItemListItemDto) => RowAction[]
}

export function createItemColumns({
  copy,
  getActions,
}: ItemColumnsOptions): ColumnDef<ItemListItemDto>[] {
  return [
    {
      accessorKey: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.name}</div>
      ),
    },
    {
      accessorKey: "sku",
      header: copy.sku,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.sku ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "categoryName",
      header: copy.category,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.categoryName}
        </span>
      ),
    },
    {
      id: "baseUnit",
      header: copy.baseUnit,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {copy.unitLabel(row.original.baseUnit)}
        </span>
      ),
    },
    {
      id: "tracking",
      header: copy.tracking,
      enableSorting: false,
      cell: ({ row }) => (
        <ItemTrackingBadges
          isInventoryTracked={row.original.isInventoryTracked}
          isBatchTracked={row.original.isBatchTracked}
          trackedLabel={copy.trackedLabel}
          untrackedLabel={copy.untrackedLabel}
          batchLabel={copy.batchLabel}
        />
      ),
    },
    {
      id: "availableStock",
      header: copy.availableStock,
      enableSorting: false,
      cell: ({ row }) => {
        const item = row.original
        if (!item.isInventoryTracked) {
          return <span className="text-muted-foreground">—</span>
        }
        const qty = formatQuantity(item.availableQuantity)
        return (
          <span className="font-mono text-sm font-medium text-foreground tabular-nums">
            {qty} {item.baseUnit.symbol}
          </span>
        )
      },
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ItemStatusBadge
          isActive={row.original.isActive}
          activeLabel={copy.activeLabel}
          inactiveLabel={copy.inactiveLabel}
        />
      ),
    },
    createActionsColumn<ItemListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (item) => copy.actionsFor(item.name),
      getActions,
    }),
  ]
}
