import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { OvertimeRuleDto } from "../types.js"
import { OvertimeRuleDialog } from "./overtime-rule-dialog.js"

export type OvertimeRuleButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  ruleId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (rule: OvertimeRuleDto) => void
}

export function OvertimeRuleButton({
  orgId,
  ruleId,
  display = "text",
  className,
  onSuccess,
}: OvertimeRuleButtonProps) {
  const { t } = useTranslation("attendance")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(ruleId)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  return (
    <>
      {isUpdate && display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant={isUpdate ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <OvertimeRuleDialog
        orgId={orgId}
        ruleId={ruleId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
