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
  return (
    <SalesInvoiceList
      orgId={orgId}
      headerAction={
        <div className="flex flex-wrap justify-end gap-2">
          {/* Three labelled actions do not fit beside the title at 390px, so they wrap instead of
              pushing the header sideways on a phone. */}
          <Button
            variant="outline"
            onClick={() =>
              navigate({
                to: "/organization/$orgId/sales-invoices/reports",
                params: { orgId },
              })
            }
          >
            {t("ui.reports.open")}
          </Button>
          {/* Quick sale is its own flow, so it keeps its own labelled entry (#952). */}
          <Button
            variant="outline"
            onClick={() =>
              navigate({
                to: "/organization/$orgId/pos-sales/new",
                params: { orgId },
              })
            }
          >
            {t("ui.quickSale")}
          </Button>
          {/* An invoice is raised from a sales order, which is where the invoice action lives. */}
          <Button
            onClick={() =>
              navigate({
                to: "/organization/$orgId/sales-orders",
                params: { orgId },
              })
            }
          >
            {t("ui.create")}
          </Button>
        </div>
      }
      onViewInvoice={(invoiceId) =>
        navigate({
          to: "/organization/$orgId/sales-invoices/$invoiceId",
          params: { orgId, invoiceId },
        })
      }
    />
  )
}
