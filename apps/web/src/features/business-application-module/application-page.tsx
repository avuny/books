import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useAssignedApplication } from "./business-application-api"
import {
  toApplicationView,
  type ApplicationLocale,
} from "./lib/application-view"
import { moduleLabel } from "./lib/module-labels"

/**
 * What this organization's Business Application actually contains (#1435).
 *
 * Read-only on purpose: the composition is set on the platform side and pinned to a published
 * version, so a tenant screen that could edit it would be a second source of truth. The smallest
 * honest rendering is the assignment facts plus each mode's sections and the modules they assign;
 * turning that into navigation is a design decision this lane does not take.
 *
 * The heading renders in every state, including loading and failure. A screen that drops its own
 * title while it is busy or broken reads as a missing page, and a capture of it cannot say which
 * state it was in.
 */
export function ApplicationPage({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const locale: ApplicationLocale = i18n.language?.startsWith("ar")
    ? "ar"
    : "en"
  const { isLoading, isError, notAssigned, application } =
    useAssignedApplication(orgId)

  const heading = (
    <div>
      <h1 className="text-xl font-semibold">{t("application.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("application.intro")}</p>
    </div>
  )

  if (isLoading)
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {heading}
        <Skeleton className="h-64 w-full" />
      </div>
    )

  if (notAssigned)
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {heading}
        <p className="text-sm text-muted-foreground">
          {t("application.notAssigned")}
        </p>
      </div>
    )

  if (isError || !application)
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {heading}
        <p className="text-destructive">{t("application.error")}</p>
      </div>
    )

  const view = toApplicationView(application, locale)
  const assignedOn = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
  }).format(new Date(view.assignedAt))

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {heading}

      <Card>
        <CardHeader>
          <CardTitle>{view.name}</CardTitle>
          <CardDescription>
            {t("application.version", { number: view.versionNumber })} ·{" "}
            {t("application.assignedOn", { date: assignedOn })} ·{" "}
            {t(`application.source.${view.source}`)}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {t("application.modesCount", { count: view.modes.length })}
        </CardContent>
      </Card>

      {view.modes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("application.noModes")}
        </p>
      ) : (
        view.modes.map((mode) => (
          <Card key={mode.key}>
            <CardHeader>
              <CardTitle className="text-base">{mode.label}</CardTitle>
              <CardDescription>{mode.key}</CardDescription>
            </CardHeader>
            <CardContent>
              {mode.sections.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("application.noSections")}
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {mode.sections.map((section) => (
                    <li key={section.key} className="flex flex-col gap-1">
                      <span className="text-sm font-medium">
                        {section.label}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {section.moduleKeys.map((moduleKey) => (
                          <Badge key={moduleKey} variant="secondary">
                            {moduleLabel(moduleKey, locale)}
                          </Badge>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
