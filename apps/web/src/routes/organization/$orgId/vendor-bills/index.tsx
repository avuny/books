import { useState } from "react"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { Button } from "@workspace/ui/components/button"
import { useTranslation } from "react-i18next"

import {
  CreateBillDialog,
  useVendorBillAbilities,
  VendorBillList,
} from "@/features/vendor-bill-module"

export const Route = createFileRoute("/organization/$orgId/vendor-bills/")({
  component: VendorBillsPage,
})

function VendorBillsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  const { t } = useTranslation("vendor-bill")
  const abilities = useVendorBillAbilities(orgId)
  const [creating, setCreating] = useState(false)
  const openBill = (billId: string) =>
    navigate({
      to: "/organization/$orgId/vendor-bills/$billId",
      params: { orgId, billId },
    })
  return (
    <>
      <VendorBillList
        orgId={orgId}
        headerAction={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                navigate({
                  to: "/organization/$orgId/vendor-bills/reports",
                  params: { orgId },
                })
              }
            >
              {t("ui.reports.open")}
            </Button>
            {abilities.canCreateBill ? (
              <Button onClick={() => setCreating(true)}>
                {t("ui.create.new")}
              </Button>
            ) : null}
          </div>
        }
        onViewBill={openBill}
      />
      {creating ? (
        <CreateBillDialog
          orgId={orgId}
          onClose={() => setCreating(false)}
          onCreated={openBill}
        />
      ) : null}
    </>
  )
}
