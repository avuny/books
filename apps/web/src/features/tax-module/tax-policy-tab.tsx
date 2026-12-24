import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"

import { useTaxLabels } from "./labels"
import { useTaxAbilities, useTaxPolicy, useTaxPolicyMutation } from "./tax-api"

export function TaxPolicyTab({ orgId }: { orgId: string }) {
  const { t } = useTranslation("tax")
  const labels = useTaxLabels()
  const abilities = useTaxAbilities(orgId)
  const { policy } = useTaxPolicy(orgId)
  const { update } = useTaxPolicyMutation(orgId)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const setMode = async (roundingMode: "PER_LINE" | "PER_DOCUMENT") => {
    setError(null)
    setSaved(false)
    try {
      await update.mutateAsync({ orgId, data: { roundingMode } })
      setSaved(true)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="tax-policy-tab">
      <h2 className="text-lg font-semibold text-foreground">
        {t("policy.title")}
      </h2>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {saved ? (
        <p className="text-sm text-green-700 dark:text-green-300">
          {t("policy.saved")}
        </p>
      ) : null}
      <div className="flex items-center gap-3 rounded-md border p-3">
        <span className="text-sm">{t("policy.rounding")}</span>
        {(["PER_LINE", "PER_DOCUMENT"] as const).map((mode) => (
          <Button
            key={mode}
            size="sm"
            variant={policy?.roundingMode === mode ? "secondary" : "outline"}
            disabled={!abilities.canUpdate || update.isPending}
            onClick={() => setMode(mode)}
            data-testid={`policy-${mode}`}
          >
            {labels.roundingModes[mode]}
          </Button>
        ))}
      </div>
    </div>
  )
}
