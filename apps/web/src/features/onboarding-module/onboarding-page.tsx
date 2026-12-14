import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import {
  ChecklistInstanceList,
  ChecklistTemplateList,
  MyTasksList,
} from "./list/index.js"
import { ChecklistTemplateDetails } from "./details/index.js"

export type OnboardingPageProps = {
  orgId: string
  /** The route decides how to navigate to the instance page. */
  onViewInstance: (checklistInstanceId: string) => void
}

type OnboardingTab = "checklists" | "templates" | "myTasks"

/**
 * Onboarding home (`/hr/checklists`, NAV.md §2): the checklists list,
 * with the template editor as a tab (the template has no sidebar entry
 * of its own) and the my-tasks list as a third tab.
 */
export function OnboardingPage({ orgId, onViewInstance }: OnboardingPageProps) {
  const { t } = useTranslation("onboarding")
  const [tab, setTab] = useState<OnboardingTab>("checklists")
  const [templateId, setTemplateId] = useState<string | null>(null)

  if (templateId) {
    return (
      <ChecklistTemplateDetails
        orgId={orgId}
        templateId={templateId}
        onBack={() => setTemplateId(null)}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("list.checklistInstances.title")}
        className="flex flex-wrap gap-1"
      >
        {(
          [
            ["checklists", t("list.checklistInstances.title")],
            ["templates", t("list.checklistTemplates.title")],
            ["myTasks", t("list.myTasks.title")],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            variant={tab === value ? "default" : "ghost"}
            size="sm"
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "checklists" ? (
        <ChecklistInstanceList orgId={orgId} onViewInstance={onViewInstance} />
      ) : tab === "templates" ? (
        <ChecklistTemplateList
          orgId={orgId}
          onViewTemplate={(id) => setTemplateId(id)}
        />
      ) : (
        <MyTasksList orgId={orgId} onViewInstance={onViewInstance} />
      )}
    </div>
  )
}
