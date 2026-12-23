import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import {
  useAssemblyOrderAbilities,
  useItemAssemblyOrders,
} from "./assembly-order-api"
import { statusLabel } from "./lib/labels"

/** "Assembly orders" section on the item detail overview: what was built from or into this item. */
export function ItemAssemblyPanel({
  orgId,
  itemId,
}: {
  orgId: string
  itemId: string
}) {
  const { t } = useTranslation("assembly-order")
  const abilities = useAssemblyOrderAbilities(orgId)
  const items = useItemAssemblyOrders(orgId, itemId, abilities.canRead)
  if (!abilities.canRead) return null

  return (
    <section>
      <h3 className="mb-2 text-sm font-medium">{t("page.itemOrders")}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("page.empty")}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {items.map((order) => (
            <li key={order.id}>
              <Link
                to="/organization/$orgId/assembly-orders/$orderId"
                params={{ orgId, orderId: order.id }}
                className="text-primary underline-offset-4 hover:underline"
              >
                {order.number}
              </Link>
              <span className="ms-2 text-xs text-muted-foreground">
                {order.assemblyDate} · {order.outputQty ?? ""} ·{" "}
                {statusLabel(t, order.status)}
                {order.totalCostMinor === null
                  ? ""
                  : ` · ${order.totalCostMinor}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
