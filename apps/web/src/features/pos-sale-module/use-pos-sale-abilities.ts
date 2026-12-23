import { useMemo } from "react"

import { useGetMyPermissions } from "@/api"

import { posSaleCanCreate } from "./pos-sale-permissions"

/**
 * What the register knows about the sale's permission. `loading` matters: a screen that disables Charge
 * while permissions are still in flight would flash a locked button at every cashier who does have the
 * permission, so the gate treats an unknown answer as "do not block yet".
 */
export function usePosSaleAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(
    () => ({
      canCreateSale: posSaleCanCreate(snapshot),
      loading: query.isLoading,
    }),
    [snapshot, query.isLoading]
  )
}
