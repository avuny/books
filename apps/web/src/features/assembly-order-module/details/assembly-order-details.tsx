import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyOrder,
  useAssemblyOrderAbilities,
  useAssemblyOrderTrace,
  useCancelAssemblyOrderMutation,
  useDeleteAssemblyOrderMutation,
  usePostAssemblyOrderMutation,
  useRefreshAssemblyOrder,
  useReverseAssemblyOrderMutation,
} from "../assembly-order-api"
import { AssemblyOrderDetailsView } from "./assembly-order-details-view"

/**
 * The order detail. Reads the order and, once it is posted or reversed, its batch trace; owns the
 * post, reverse, cancel and delete actions, each of which refreshes the order before it moves on.
 */
export function AssemblyOrderDetails({
  orgId,
  orderId,
}: {
  orgId: string
  orderId: string
}) {
  const { t } = useTranslation("assembly-order")
  const navigate = useNavigate()
  const abilities = useAssemblyOrderAbilities(orgId)
  const detail = useAssemblyOrder(orgId, orderId)
  const order = detail.order

  const cancel = useCancelAssemblyOrderMutation(orgId)
  const del = useDeleteAssemblyOrderMutation(orgId)
  const post = usePostAssemblyOrderMutation(orgId)
  const reverse = useReverseAssemblyOrderMutation(orgId)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const refresh = useRefreshAssemblyOrder(orgId, orderId)
  const status = order?.status
  const { trace } = useAssemblyOrderTrace(
    orgId,
    orderId,
    status === "POSTED" || status === "REVERSED"
  )
  const act = async (fn: () => Promise<unknown>, after?: () => void) => {
    setError(null)
    setPending(true)
    try {
      await fn()
      refresh()
      after?.()
    } catch (e) {
      setError(parseApiError(e).message || t("page.invalid"))
    } finally {
      setPending(false)
    }
  }

  if (!order)
    return detail.isLoading ? (
      <p className="text-sm text-muted-foreground">{t("page.saving")}</p>
    ) : null

  const back = () =>
    navigate({ to: "/organization/$orgId/assembly-orders", params: { orgId } })

  return (
    <AssemblyOrderDetailsView
      order={order}
      trace={trace}
      abilities={{
        canUpdate: abilities.canUpdate,
        canCreate: abilities.canCreate,
        canPost: abilities.canPost,
        canReverse: abilities.canReverse,
        canCancel: abilities.canCancel,
        canDelete: abilities.canDelete,
      }}
      pending={pending}
      error={error}
      onEdit={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/edit/$orderId",
          params: { orgId, orderId },
        })
      }
      onCopy={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/copy/$orderId",
          params: { orgId, orderId },
        })
      }
      onPost={() => {
        if (!window.confirm(t("page.postConfirm"))) return
        void act(() => post.mutateAsync({ orgId, id: orderId }))
      }}
      onReverse={() => {
        const reason = window.prompt(t("page.reverseReason"))
        if (reason === null) return
        if (!reason.trim()) {
          setError(t("page.invalid"))
          return
        }
        void act(() =>
          reverse.mutateAsync({
            orgId,
            id: orderId,
            data: { reason: reason.trim() },
          })
        )
      }}
      onCancel={() => act(() => cancel.mutateAsync({ orgId, id: orderId }))}
      onDelete={() => {
        if (!window.confirm(t("page.deleteConfirm"))) return
        void act(() => del.mutateAsync({ orgId, id: orderId }), back)
      }}
      onViewCostBreakdown={() =>
        navigate({
          to: "/organization/$orgId/assembly-orders/cost-breakdown/$orderId",
          params: { orgId, orderId },
        })
      }
      onBack={back}
    />
  )
}
