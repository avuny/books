import { useState } from "react"
import { Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { AssetHandoverDto } from "../types.js"
import { AssetHandoverDialog } from "./asset-handover-dialog.js"

export type AssetHandoverButtonProps = {
  orgId: string
  instanceId: string
  className?: string
  onSuccess?: (handover: AssetHandoverDto) => void
}

export function AssetHandoverButton({
  orgId,
  instanceId,
  className,
  onSuccess,
}: AssetHandoverButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="default"
        className={className}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden />
        {t("actions.create")}
      </Button>

      <AssetHandoverDialog
        orgId={orgId}
        instanceId={instanceId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
