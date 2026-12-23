import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { useListItemBoms, useListItemUsedIn } from "@/api"
import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"

/** "Bills of materials" + "Used in" sections on the item detail overview tab. */
export function ItemBomPanels({
  orgId,
  itemId,
}: {
  orgId: string
  itemId: string
}) {
  const { t } = useTranslation("bill-of-materials")
  const abilities = useResourceAbilities(orgId, "bill-of-materials")
  const boms = useListItemBoms(orgId, itemId, {
    query: { enabled: abilities.canRead },
  })
  const usedIn = useListItemUsedIn(orgId, itemId, {
    query: { enabled: abilities.canRead },
  })
  if (!abilities.canRead) return null

  const bomItems = boms.data?.data?.items ?? []
  const usedInItems = usedIn.data?.data?.items ?? []

  return (
    <>
      <section>
        <h3 className="mb-2 text-sm font-medium">{t("page.itemBoms")}</h3>
        {bomItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("page.empty")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {bomItems.map((b) => (
              <li key={b.id}>
                <Link
                  to="/organization/$orgId/boms/$bomId"
                  params={{ orgId, bomId: b.id }}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {b.code} · {b.name}
                </Link>
                <span className="ms-2 text-xs text-muted-foreground">
                  {b.isDefault
                    ? t("page.default")
                    : b.isActive
                      ? t("page.active")
                      : t("page.inactive")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">{t("page.usedIn")}</h3>
        {usedInItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("page.empty")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {usedInItems.map((b) => (
              <li key={b.id}>
                <Link
                  to="/organization/$orgId/boms/$bomId"
                  params={{ orgId, bomId: b.id }}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {b.code} · {b.name}
                </Link>
                <span className="ms-2 text-xs text-muted-foreground">
                  {b.outputItemName ?? b.outputItemId}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
