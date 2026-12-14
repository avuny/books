import type { ReactNode } from "react"

import { useFeatureEnabled } from "./feature-api"

/** Shows its children only when the feature is on for the organization. */
export function FeatureGate({
  orgId,
  feature,
  children,
  fallback = null,
}: {
  orgId: string
  /** "multi_unit" or "feature.multi_unit". */
  feature: string
  children: ReactNode
  fallback?: ReactNode
}) {
  return useFeatureEnabled(orgId, feature) ? <>{children}</> : <>{fallback}</>
}
