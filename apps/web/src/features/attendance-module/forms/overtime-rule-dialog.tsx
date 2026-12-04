import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { OvertimeRuleDto } from "../types.js"
import { CreateOvertimeRule } from "./create-overtime-rule.js"
import { UpdateOvertimeRule } from "./update-overtime-rule.js"

export type OvertimeRuleDialogProps = {
  orgId: string
  ruleId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (rule: OvertimeRuleDto) => void
}

export function OvertimeRuleDialog({
  orgId,
  ruleId,
  open,
  onOpenChange,
  onSuccess,
}: OvertimeRuleDialogProps) {
  const { t } = useTranslation("attendance")
  const mode = ruleId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (rule: OvertimeRuleDto) => {
    close()
    onSuccess?.(rule)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`overtimeRule.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`overtimeRule.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {ruleId ? (
          <UpdateOvertimeRule
            key={ruleId}
            orgId={orgId}
            ruleId={ruleId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateOvertimeRule orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
