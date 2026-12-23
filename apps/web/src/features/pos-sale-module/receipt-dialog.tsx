import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { usePosSaleReceipt } from "./pos-sale-api"
import { ReceiptView } from "./receipt"

type Props = {
  orgId: string
  saleId: string | null
  /** Shown as the title: "Sale complete" right after a sale, "Sales receipt" when reprinting. */
  completed?: boolean
  onClose: () => void
  onNewSale?: () => void
}

export function ReceiptDialog({
  orgId,
  saleId,
  completed,
  onClose,
  onNewSale,
}: Props) {
  const { t } = useTranslation("pos-sale")
  const { receipt, isLoading, error } = usePosSaleReceipt(orgId, saleId)

  return (
    <Dialog open={Boolean(saleId)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {completed ? t("ui.doneTitle") : t("ui.receipt.title")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("ui.receipt.title")}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">
            {t("ui.loadingReceipt")}
          </p>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive">{t("ui.receiptError")}</p>
        ) : null}
        {receipt ? (
          <div className="rounded-md border bg-white">
            <ReceiptView receipt={receipt} />
          </div>
        ) : null}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" onClick={onClose}>
            {t("ui.close")}
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={!receipt}
              onClick={() => window.print()}
            >
              {t("ui.print")}
            </Button>
            {onNewSale ? (
              <Button onClick={onNewSale}>{t("ui.newSaleButton")}</Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
