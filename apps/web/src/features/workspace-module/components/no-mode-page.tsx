// Composition only: strings + workspace modes wired into the page-level state.
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"

import { useModeWorkspace } from "../workspace-api"
import { useRequestedMode } from "./use-requested-mode"

/**
 * Page-level state for a route that belongs to no app mode (#1866 case 3): a stale
 * link or a destination no mode and no shell destination declares. Rendered inside
 * the org shell by the catch-all route, so the member keeps the shell context —
 * the mode control and sidebar already read as outside app modes — and gets a way
 * back: their mode list, or the workspace. Never a bare router 404.
 */
export function NoModePage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("workspace")
  const mode = useRequestedMode(orgId)
  const workspace = useModeWorkspace(orgId, mode.requested.mode, {
    enabled: mode.ready,
  })
  const modes = workspace.isError ? [] : (workspace.data?.availableModes ?? [])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 p-6">
      <h1 className="text-xl font-semibold">{t("noModeTitle")}</h1>
      <p className="text-muted-foreground">{t("noModeBody")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          render={
            <Link
              to="/organization/$orgId/workspace"
              params={{ orgId }}
              search={{ mode: undefined }}
            />
          }
        >
          {t("noModeBack")}
        </Button>
        {modes.map((available) => (
          <Button
            key={available.modeId}
            variant="outline"
            render={
              <Link
                to="/organization/$orgId/workspace"
                params={{ orgId }}
                search={{ mode: available.modeId }}
              />
            }
          >
            {available.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
