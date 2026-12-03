import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"

import { SalesInvoiceList } from "@/features/sales-invoice-module"

export const Route = createFileRoute("/organization/$orgId/sales-invoices/")({
  component: SalesInvoicesPage,
})

function SalesInvoicesPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()
  const { t } = useTranslation("sales-invoice")
  const { t: tPos } = useTranslation("pos-sale")
  return (
    <SalesInvoiceList
      orgId={orgId}
      headerAction={
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate({ to: "/organization/$orgId/sales-invoices/reports", params: { orgId } })}>
            {t("ui.reports.open")}
          </Button>
          <Button onClick={() => navigate({ to: "/organization/$orgId/pos-sales/new", params: { orgId } })}>
            {tPos("ui.newSale")}
          </Button>
        </div>
      }
      onViewInvoice={(invoiceId) =>
        navigate({ to: "/organization/$orgId/sales-invoices/$invoiceId", params: { orgId, invoiceId } })
      }
    />
  )
}
