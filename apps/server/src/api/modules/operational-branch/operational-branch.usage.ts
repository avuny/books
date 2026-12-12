import type { Tx } from "@avuny/db"

/**
 * "Does anything reference this branch yet?" port.
 *
 * B1 ships the master alone: no warehouse, register, shift, document or session points at a branch,
 * so no provider is registered and `isReferenced` is a definite `false`, not an unknown. B2
 * (`warehouses.branch_id`) and B7 (registers, shifts, documents) register their providers here, and
 * the code-lock and hard-delete rules start answering from them without a change in the service.
 */
export interface OperationalBranchUsageProvider {
  isReferenced(orgId: string, branchId: string, tx?: Tx): Promise<boolean>
}

export function createOperationalBranchUsageRegistry(providers: OperationalBranchUsageProvider[] = []) {
  return {
    providerCount: providers.length,
    async isReferenced(orgId: string, branchId: string, tx?: Tx): Promise<boolean> {
      for (const provider of providers) {
        if (await provider.isReferenced(orgId, branchId, tx)) return true
      }
      return false
    },
  }
}

export type OperationalBranchUsageRegistry = ReturnType<typeof createOperationalBranchUsageRegistry>

/** B1 registry: no provider, so a branch is never "used" yet. B2 and B7 add theirs. */
export const operationalBranchUsageRegistry = createOperationalBranchUsageRegistry()
