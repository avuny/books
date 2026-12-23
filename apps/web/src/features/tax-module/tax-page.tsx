import { useState } from "react"
import { useTranslation } from "react-i18next"

import { TaxCalculateTab } from "./tax-calculate-tab"
import { TaxClassesTab } from "./tax-classes-tab"
import { TaxCoverageNotice } from "./tax-coverage-notice"
import { TaxCodesTab } from "./tax-codes-tab"
import { TaxGroupsTab } from "./tax-groups-tab"
import { TaxPolicyTab } from "./tax-policy-tab"
import { TaxProfilesTab } from "./tax-profiles-tab"
import { TaxRulesTab } from "./tax-rules-tab"
import type { TaxTab } from "./types"

const TABS: TaxTab[] = [
  "codes",
  "groups",
  "classes",
  "rules",
  "profiles",
  "policy",
  "calculate",
]

export function TaxPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("tax")
  const [tab, setTab] = useState<TaxTab>("codes")

  return (
    <div className="flex flex-col gap-4" data-testid="tax-page">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          {t("page.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("page.description")}</p>
      </div>
      <TaxCoverageNotice
        orgId={orgId}
        direction="SALES"
        onReview={() => setTab("rules")}
      />
      <div
        className="flex flex-wrap gap-1 border-b"
        role="tablist"
        aria-label={t("page.title")}
      >
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            data-testid={`tax-tab-${key}`}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-sm ${
              tab === key
                ? "border-b-2 border-primary font-medium text-foreground"
                : "text-muted-foreground"
            }`}
          >
            {t(`tabs.${key}`)}
          </button>
        ))}
      </div>
      {tab === "codes" ? <TaxCodesTab orgId={orgId} /> : null}
      {tab === "groups" ? <TaxGroupsTab orgId={orgId} /> : null}
      {tab === "classes" ? <TaxClassesTab orgId={orgId} /> : null}
      {tab === "rules" ? <TaxRulesTab orgId={orgId} /> : null}
      {tab === "profiles" ? <TaxProfilesTab orgId={orgId} /> : null}
      {tab === "policy" ? <TaxPolicyTab orgId={orgId} /> : null}
      {tab === "calculate" ? <TaxCalculateTab orgId={orgId} /> : null}
    </div>
  )
}
