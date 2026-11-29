import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { UnitList } from "@/features/unit-module"

export const Route = createFileRoute("/organization/$orgId/units/")({
  component: UnitsPage,
})

function UnitsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  const { t } = useTranslation("data-exchange")

  return (
    <>
      <div className="flex justify-end px-4 pt-2">
        <Link to="/organization/$orgId/data/export" params={{ orgId }} search={{ entity: "unit" }} className="text-sm underline">
          {t("export.title")}
        </Link>
      </div>
      <UnitList
      orgId={orgId}
      onViewUnit={(unitId) =>
        navigate({
          to: "/organization/$orgId/units/$unitId",
          params: { orgId, unitId },
        })
      }
    />
    </>
  )
}
