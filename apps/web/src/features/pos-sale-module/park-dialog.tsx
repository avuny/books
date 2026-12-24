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

/**
 * The park/preserve/cancel choice before a non-empty POS cart is left behind (#624 criterion 3).
 *
 * Three outcomes and no fourth: keep the cart and leave (it is already preserved on this
 * device), discard the cart and leave, or stay. Closing the dialog by escape or backdrop is
 * "stay" — the safe answer is the one that loses nothing, and a dismissal must never be read
 * as consent to discard a cart.
 */
export type ParkChoice = "preserve" | "discard" | "stay"

type Props = {
  open: boolean
  onChoose: (choice: ParkChoice) => void
}

export function ParkDialog({ open, onChoose }: Props) {
  const { t } = useTranslation("pos-sale")
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onChoose("stay")}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("ui.parkTitle")}</DialogTitle>
          <DialogDescription>{t("ui.parkDescription")}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:flex-col sm:items-stretch">
          <Button onClick={() => onChoose("preserve")}>
            {t("ui.parkPreserve")}
          </Button>
          <Button variant="outline" onClick={() => onChoose("discard")}>
            {t("ui.parkDiscard")}
          </Button>
          <Button variant="ghost" onClick={() => onChoose("stay")}>
            {t("ui.parkStay")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
