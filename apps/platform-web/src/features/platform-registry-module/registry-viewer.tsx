import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { Button } from "@workspace/ui/components/button"

import {
  usePlatformGetRegistry,
  usePlatformListModuleOverrides,
  usePlatformListSidebarOverrides,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

import {
  ModuleOverrideDialog,
  type ModuleOverrideTarget,
} from "./module-override-dialog"
import {
  SidebarOverrideDialog,
  type OverrideTarget,
} from "./sidebar-override-dialog"

/** Read-only view of the code registry (A3-01). Nothing here writes. */
export function RegistryViewer() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformGetRegistry()
  const data = query.data?.data
  const overridesQuery = usePlatformListSidebarOverrides()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-permission-catalog")
  const [target, setTarget] = useState<OverrideTarget | null>(null)
  const moduleOverridesQuery = usePlatformListModuleOverrides()
  const overrides = overridesQuery.data?.data.overrides ?? []
  const moduleOverrides = moduleOverridesQuery.data?.data.overrides ?? []
  const [moduleTarget, setModuleTarget] = useState<ModuleOverrideTarget | null>(
    null
  )
  const find = (kind: "heading" | "option", name: string) =>
    overrides.find((o) => o.kind === kind && o.name === name) ?? null
  const editButton = (
    kind: "heading" | "option",
    name: string,
    label: string
  ) => {
    const current = find(kind, name)
    return (
      <div className="flex items-center justify-end gap-2">
        {current && (
          <Badge variant="outline">{t("registry.override.overridden")}</Badge>
        )}
        {canEdit && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setTarget({
                kind,
                name,
                registryLabel: label,
                current,
                groups: data?.groups.map((g) => ({
                  name: g.key,
                  label: g.label.en,
                })),
              })
            }
          >
            {t("registry.override.edit")}
          </Button>
        )}
      </div>
    )
  }

  if (query.isPending || !data) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <SidebarOverrideDialog target={target} onClose={() => setTarget(null)} />
      <ModuleOverrideDialog
        target={moduleTarget}
        onClose={() => setModuleTarget(null)}
      />
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("registry.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("registry.description")}
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("registry.sidebar")}
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("registry.columns.label")}</TableHead>
              <TableHead>{t("registry.columns.icon")}</TableHead>
              <TableHead>{t("registry.columns.path")}</TableHead>
              <TableHead>{t("registry.columns.product")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.groups.map((group) => (
              <>
                <TableRow key={group.key} className="bg-muted/40">
                  <TableCell className="font-medium">
                    {group.label.en}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {group.icon}
                  </TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell>
                    {editButton("heading", group.key, group.label.en)}
                  </TableCell>
                </TableRow>
                {data.modules
                  .filter((m) => m.sidebar?.group === group.key)
                  .map((m) => (
                    <TableRow key={m.key}>
                      <TableCell className="pl-6">
                        {m.sidebar!.label.en}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {m.sidebar!.icon}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {m.sidebar!.path}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {m.product}
                      </TableCell>
                      <TableCell>
                        {editButton(
                          "option",
                          m.key.replace(/_([a-z0-9])/g, (_, ch: string) =>
                            ch.toUpperCase()
                          ),
                          m.sidebar!.label.en
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
              </>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("registry.modules")}
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("registry.columns.module")}</TableHead>
              <TableHead>{t("registry.columns.name")}</TableHead>
              <TableHead>{t("registry.columns.product")}</TableHead>
              <TableHead>{t("registry.columns.actions")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.modules.map((m) => (
              <TableRow key={m.key}>
                <TableCell className="font-mono text-xs">
                  {m.key}
                  {m.scopable && (
                    <span
                      className="ml-2 text-muted-foreground"
                      title={t("registry.scopable")}
                    >
                      *
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-foreground">{m.name.en}</span>
                    {m.overridden.name && (
                      <Badge variant="outline">
                        {t("registry.override.overridden")}
                      </Badge>
                    )}
                  </div>
                  {m.description.en !== "" && (
                    <p className="text-xs text-muted-foreground">
                      {m.description.en}
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {m.product}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {m.actions.map((a) => (
                      <Badge
                        key={a.key}
                        variant={a.grantable ? "secondary" : "outline"}
                        title={
                          a.event
                            ? t("registry.logged", { event: a.event })
                            : undefined
                        }
                      >
                        {a.key}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setModuleTarget({
                          module: m.key,
                          registryNameEn: m.name.en,
                          registryNameAr: m.name.ar,
                          registryDescriptionEn: m.description.en,
                          registryDescriptionAr: m.description.ar,
                          current:
                            moduleOverrides.find((o) => o.module === m.key) ??
                            null,
                        })
                      }
                    >
                      {t("registry.override.edit")}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          {t("registry.grantable")}: filled badge. {t("registry.scopable")}: *
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("registry.platform")}
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("registry.columns.module")}</TableHead>
              <TableHead>{t("registry.columns.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.platformModules.map((m) => (
              <TableRow key={m.key}>
                <TableCell className="font-mono text-xs">{m.key}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {m.actions.map((a) => (
                      <Badge key={a} variant="secondary">
                        {a}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  )
}
