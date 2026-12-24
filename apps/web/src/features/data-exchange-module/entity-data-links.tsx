import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { unwrap } from "@workspace/ui/lib/api-error"
import type { DataExchangeEntityDto } from "@avuny/contracts"

import { useListDataExchangeEntities } from "@/api"

/** Import and export links for a list page. Each shows only when the user holds that key for the entity. */
export function EntityDataLinks({
  orgId,
  entity,
}: {
  orgId: string
  entity: string
}) {
  const { t } = useTranslation("data-exchange")
  const q = useListDataExchangeEntities(orgId)
  const items = q.data
    ? unwrap<{ items: DataExchangeEntityDto[] }>(q.data).items
    : []
  const e = items.find((i) => i.key === entity)
  if (!e || (!e.canImport && !e.canExport)) return null
  return (
    <div className="flex justify-end gap-4 px-4 pt-2 text-sm">
      {e.canImport ? (
        <Link
          to="/organization/$orgId/data/import"
          params={{ orgId }}
          search={{ entity }}
          className="underline"
        >
          {t("import.title")}
        </Link>
      ) : null}
      {e.canExport ? (
        <Link
          to="/organization/$orgId/data/export"
          params={{ orgId }}
          search={{ entity }}
          className="underline"
        >
          {t("export.title")}
        </Link>
      ) : null}
    </div>
  )
}
