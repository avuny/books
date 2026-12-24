import { FinalSettlementList } from "./list/index.js"

export type SettlementsPageProps = {
  orgId: string
  /** The route decides how to navigate to the settlement page. */
  onViewSettlement: (settlementId: string) => void
}

/**
 * Settlements home (`/hr/settlements`, NAV.md §2): the final
 * settlements list. The worksheet lives on the settlement detail route.
 */
export function SettlementsPage({
  orgId,
  onViewSettlement,
}: SettlementsPageProps) {
  return (
    <FinalSettlementList orgId={orgId} onViewSettlement={onViewSettlement} />
  )
}
