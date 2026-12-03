import { useMemo } from "react"
import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import { useGetMyPermissions } from "@/api"

const NONE = {
  canRead: false,
  canCreate: false,
  canUpdate: false,
  canDelete: false,
  canPost: false,
  canReverse: false,
  canCancel: false,
}

/**
 * What the signed-in user may do with an assembly order, including the workflow actions
 * (post, reverse, cancel) that useResourceAbilities does not cover.
 */
export function useAssemblyOrderAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data

  return useMemo(() => {
    if (!snapshot) return NONE
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map((x: any) => ({
        effect: x.effect === "deny" ? "deny" : "allow",
        resource: x.resource,
        action: x.action,
        resourceId: x.resourceId ?? "*",
      })),
    }
    const can = (k: string) => hasPermission(s, k as any)
    return {
      canRead: can("read:assembly-order"),
      canCreate: can("create:assembly-order"),
      canUpdate: can("update:assembly-order"),
      canDelete: can("delete:assembly-order"),
      canPost: can("post:assembly-order"),
      canReverse: can("reverse:assembly-order"),
      canCancel: can("cancel:assembly-order"),
    }
  }, [snapshot])
}
