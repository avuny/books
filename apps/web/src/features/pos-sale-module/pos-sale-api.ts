/**
 * The only file in this module that knows the shape of the generated API client (@/api).
 */
import { useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { PosSaleList, PosSaleReceipt } from "@avuny/contracts"

import type { LocationReadiness } from "./cart-persistence"

import {
  getItem,
  listItemSaleOptions,
  lookupItemByCode,
  getListPosSalesQueryKey,
  useAdvancePosSale,
  useCancelPosSale,
  useCreatePosSale,
  useGetPosSaleReceipt,
  useListPosSales,
} from "@/api"
import {
  useListWarehouseLocationOptions,
  useListWarehouseOptions,
  usePreviewSalesOrderNumber,
} from "@/api"

export { useItemSource } from "../sales-order-module/sales-order-api"
export { usePartyOptions } from "../party-module/options"

const NO_ITEMS: PosSaleList["items"] = []

export function usePosSales(orgId: string) {
  const query = useListPosSales(orgId, { limit: 100 })
  const items = useMemo(
    () => (query.data?.data?.items ?? NO_ITEMS) as PosSaleList["items"],
    [query.data]
  )
  return { items, isLoading: query.isLoading, error: query.error }
}

export function usePosSaleReceipt(orgId: string, saleId: string | null) {
  const query = useGetPosSaleReceipt(orgId, saleId ?? "", {
    query: { enabled: Boolean(saleId) },
  })
  const receipt = useMemo(
    () => (query.data?.data ?? null) as PosSaleReceipt | null,
    [query.data]
  )
  return { receipt, isLoading: query.isLoading, error: query.error }
}

export function useCreatePosSaleMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useCreatePosSale({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getListPosSalesQueryKey(orgId),
        }),
    },
  })
}

/**
 * Run the next step of a sale the cashier is driving (#1549). A whole sale is four posting lifecycles, which is
 * more database round trips than one request may make, so the client sends one step per request until the sale
 * is no longer PROCESSING.
 */
export function useAdvancePosSaleMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useAdvancePosSale({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getListPosSalesQueryKey(orgId),
        }),
    },
  })
}

/**
 * Cancel a sale from the register (#1677). The route reverses every document the sale posted, newest first, and
 * only then records the row as CANCELLED, so the row a cashier sees is one whose documents are already reversed.
 *
 * The generated hook takes `posSaleId`, and since #1702 so do `advance` and `receipt`, so a caller passes one name
 * for all three instead of switching vocabulary mid-flow.
 */
export function useCancelPosSaleMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useCancelPosSale({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getListPosSalesQueryKey(orgId),
        }),
    },
  })
}

/** Currency of the organization and today's date, from the same preview the sales order form uses. */
export function usePosDefaults(orgId: string) {
  const query = usePreviewSalesOrderNumber(orgId)
  return { currency: query.data?.data?.currency as string | undefined }
}

/** The first warehouse and its stockable locations, so a sale has a stock location without extra clicks. */
export function usePosLocations(orgId: string, warehouseId?: string) {
  const warehouses = useListWarehouseOptions(orgId, { limit: 50 })
  const warehouseList = useMemo(
    () =>
      (warehouses.data?.data?.items ?? []).map(
        (w: { id: string; name: string }) => ({ value: w.id, label: w.name })
      ),
    [warehouses.data]
  )
  const activeWarehouse = warehouseId || warehouseList[0]?.value || ""
  const locations = useListWarehouseLocationOptions(
    orgId,
    {
      warehouseId: activeWarehouse || undefined,
      stockableOnly: "true" as never,
      limit: 50,
    },
    { query: { enabled: Boolean(activeWarehouse) } }
  )
  const locationList = useMemo(
    () =>
      (locations.data?.data?.items ?? []).map(
        (l: { id: string; name?: string; code?: string }) => ({
          value: l.id,
          label: (l.name ?? l.code ?? l.id) as string,
        })
      ),
    [locations.data]
  )
  /**
   * Whether the location list can be trusted (#624 criterion 4). Three states, because a pending
   * list and a failed one are not the same answer as a loaded one that is genuinely empty: the
   * first two mean "we do not know", and treating either as empty is how a restore drops a good
   * cart. `ready` with no warehouses at all is the only genuine "nowhere to post this sale".
   */
  const readiness: LocationReadiness =
    warehouses.isError || locations.isError
      ? "failed"
      : warehouses.isPending
        ? "pending"
        : !activeWarehouse
          ? "ready"
          : locations.isPending
            ? "pending"
            : "ready"

  /**
   * Whether the warehouse list itself can be trusted, separately from the locations (#1912). A restore
   * has to know that a cart's warehouse is genuinely absent before it drops the cart, and an empty list
   * that is still loading looks exactly like an organization with no warehouses at all.
   */
  const warehouseReadiness: LocationReadiness = warehouses.isError
    ? "failed"
    : warehouses.isPending
      ? "pending"
      : "ready"

  return {
    warehouses: warehouseList,
    activeWarehouse,
    locations: locationList,
    readiness,
    warehouseReadiness,
  }
}

/** Unit, selling price and unit label of an item, for adding it to the cart. Price is a major-unit decimal string. */
export async function fetchSaleItem(
  orgId: string,
  itemId: string
): Promise<{
  name: string
  unitId: string
  unitLabel: string
  sellingPrice: string | null
} | null> {
  try {
    const item = (await getItem(orgId, itemId)).data
    const price = item.sellingPrice
      ? item.sellingPrice.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")
      : null
    return {
      name: item.name,
      unitId: item.baseUnit.id,
      unitLabel: item.baseUnit.symbol,
      sellingPrice: price,
    }
  } catch {
    return null
  }
}

export type SaleUnit = {
  unitId: string
  name: string
  symbol: string
  factor: string
  isBase: boolean
  /** Provenance of the factor (#570): a "global" entry is marked "via global rule" at the till. */
  source: "base" | "collection" | "global"
  sellingPrice: string | null
}
export type SaleOption = {
  id: string
  name: string
  sku: string | null
  barcode: string | null
  sellingPrice: string | null
  baseUnit: { id: string; symbol: string; name: string }
  stockOnHand: string | null
  isInventoryTracked: boolean
  units: SaleUnit[]
}

/** Search active items for the sale field. Empty on failure so the field never throws mid-sale. */
export async function searchSaleOptions(
  orgId: string,
  search: string,
  warehouseId?: string,
  locationId?: string,
  signal?: AbortSignal
): Promise<SaleOption[]> {
  try {
    const res = await listItemSaleOptions(
      orgId,
      {
        search,
        warehouseId: warehouseId || undefined,
        locationId: locationId || undefined,
        limit: 8,
      },
      undefined,
      signal
    )
    return ((res as { data?: { items?: unknown[] } }).data?.items ??
      []) as SaleOption[]
  } catch {
    return []
  }
}

/** Exact barcode or SKU match, or null. Throws nothing. */
export async function lookupSaleOption(
  orgId: string,
  code: string,
  warehouseId?: string,
  locationId?: string
): Promise<SaleOption | null> {
  try {
    const res = await lookupItemByCode(orgId, {
      code,
      warehouseId: warehouseId || undefined,
      locationId: locationId || undefined,
    })
    return ((res as { data?: unknown }).data ?? null) as SaleOption | null
  } catch {
    return null
  }
}
