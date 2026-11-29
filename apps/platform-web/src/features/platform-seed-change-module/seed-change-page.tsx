import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Spinner } from "@workspace/ui/components/spinner"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  getPlatformListSeedChangesQueryKey,
  useGetPlatformRegistryForSeed,
  usePlatformCloseSeedChange,
  usePlatformCreateSeedChange,
  usePlatformExportSeedChange,
  usePlatformGetRoleDefaults,
  usePlatformListSeedChanges,
} from "./api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

interface Op {
  op: "add" | "remove"
  effect: "allow" | "deny"
  resource: string
  action: string
  resourceId: string
}

const stmtKey = (
  s: Pick<Op, "effect" | "resource" | "action" | "resourceId">
) => `${s.effect}|${s.resource}|${s.action}|${s.resourceId}`

/** Default grants of built-in tenant roles, plus reviewed change requests (A3-03, Q19b). */
export function SeedChangePage() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-permission-catalog")
  const defaults = usePlatformGetRoleDefaults()
  const requests = usePlatformListSeedChanges()
  const registry = useGetPlatformRegistryForSeed()
  const create = usePlatformCreateSeedChange()
  const exportReq = usePlatformExportSeedChange()
  const closeReq = usePlatformCloseSeedChange()

  const roles = defaults.data?.data.roles ?? []
  const [roleName, setRoleName] = useState("")
  const role = roles.find((r) => r.name === roleName) ?? roles[0]
  const [ops, setOps] = useState<Op[]>([])
  const [title, setTitle] = useState("")
  const [reason, setReason] = useState("")
  const [addResource, setAddResource] = useState("")
  const [addAction, setAddAction] = useState("")
  const [addEffect, setAddEffect] = useState<"allow" | "deny">("allow")
  const [error, setError] = useState<string | null>(null)
  const [patch, setPatch] = useState<{ id: string; text: string } | null>(null)

  if (defaults.isPending || !role) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  const grantable = (registry.data?.data.modules ?? []).flatMap((m) =>
    m.actions
      .filter((a) => a.grantable)
      .map((a) => ({ resource: m.key, action: a.key }))
  )
  const resources = [...new Set(grantable.map((g) => g.resource))]
  const actionsFor = (r: string) => [
    "*",
    ...grantable.filter((g) => g.resource === r).map((g) => g.action),
  ]

  const fail = (e: unknown) =>
    setError(parseApiError(e).message || t("auth.signIn.genericError"))
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: getPlatformListSeedChangesQueryKey(),
    })

  const toggleRemove = (s: Op) => {
    const k = stmtKey(s)
    setOps((cur) =>
      cur.some((o) => o.op === "remove" && stmtKey(o) === k)
        ? cur.filter((o) => !(o.op === "remove" && stmtKey(o) === k))
        : [...cur, { ...s, op: "remove" }]
    )
  }
  const addOp = () => {
    if (!addResource || !addAction) return
    setOps((cur) => [
      ...cur,
      {
        op: "add",
        effect: addEffect,
        resource: addResource,
        action: addAction,
        resourceId: "*",
      },
    ])
  }
  const submit = async () => {
    setError(null)
    try {
      await create.mutateAsync({
        data: { roleName: role.name, title, reason, ops },
      })
      setOps([])
      setTitle("")
      setReason("")
      await refresh()
    } catch (e) {
      fail(e)
    }
  }
  const act = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      await refresh()
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("seedChange.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("seedChange.description")}
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section className="space-y-3">
        <div className="flex items-center gap-3">
          <Label htmlFor="sc-role">{t("seedChange.role")}</Label>
          <NativeSelect
            id="sc-role"
            value={role.name}
            onChange={(e) => {
              setRoleName(e.target.value)
              setOps([])
            }}
          >
            {roles.map((r) => (
              <NativeSelectOption key={r.name} value={r.name}>
                {r.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <p className="text-sm text-muted-foreground">{role.description}</p>
        <ul className="space-y-1 text-sm">
          {role.statements.map((s) => {
            const marked = ops.some(
              (o) => o.op === "remove" && stmtKey(o) === stmtKey(s)
            )
            return (
              <li key={stmtKey(s)} className="flex items-center gap-2">
                <Badge
                  variant={s.effect === "deny" ? "destructive" : "secondary"}
                >
                  {s.effect}
                </Badge>
                <span
                  className={`font-mono text-xs ${marked ? "line-through" : ""}`}
                >
                  {s.action} on {s.resource}
                  {s.resourceId !== "*" ? ` (${s.resourceId})` : ""}
                </span>
                {canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      toggleRemove({
                        ...s,
                        op: "remove",
                        effect: s.effect as Op["effect"],
                      })
                    }
                  >
                    {marked ? t("seedChange.keep") : t("seedChange.remove")}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {canEdit && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-foreground">
            {t("seedChange.propose")}
          </h2>
          <div className="flex flex-wrap items-end gap-2">
            <NativeSelect
              value={addEffect}
              onChange={(e) => setAddEffect(e.target.value as "allow" | "deny")}
            >
              <NativeSelectOption value="allow">allow</NativeSelectOption>
              <NativeSelectOption value="deny">deny</NativeSelectOption>
            </NativeSelect>
            <NativeSelect
              value={addResource}
              onChange={(e) => {
                setAddResource(e.target.value)
                setAddAction("")
              }}
            >
              <NativeSelectOption value="">
                {t("seedChange.resource")}
              </NativeSelectOption>
              <NativeSelectOption value="*">*</NativeSelectOption>
              {resources.map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {r}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect
              value={addAction}
              onChange={(e) => setAddAction(e.target.value)}
              disabled={!addResource}
            >
              <NativeSelectOption value="">
                {t("seedChange.action")}
              </NativeSelectOption>
              {(addResource === "*"
                ? ["*", "read"]
                : actionsFor(addResource)
              ).map((a) => (
                <NativeSelectOption key={a} value={a}>
                  {a}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              variant="outline"
              onClick={addOp}
              disabled={!addResource || !addAction}
            >
              {t("seedChange.add")}
            </Button>
          </div>
          {ops.length > 0 && (
            <ul className="space-y-1 font-mono text-xs">
              {ops.map((o) => (
                <li key={`${o.op}-${stmtKey(o)}`}>
                  {o.op === "add" ? "+" : "-"} {o.effect} {o.action} on{" "}
                  {o.resource}
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-1">
            <Label htmlFor="sc-title">{t("seedChange.requestTitle")}</Label>
            <Input
              id="sc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sc-reason">{t("seedChange.reason")}</Label>
            <Textarea
              id="sc-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <Button
            onClick={submit}
            disabled={
              create.isPending ||
              ops.length === 0 ||
              !title.trim() ||
              !reason.trim()
            }
          >
            {t("seedChange.submit")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t("seedChange.nothingApplied")}
          </p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">
          {t("seedChange.requests")}
        </h2>
        {requests.data?.data.requests.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("seedChange.none")}
          </p>
        )}
        {requests.data?.data.requests.map((r) => (
          <div key={r.id} className="space-y-2 rounded-md border p-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{r.title}</span>
              <Badge variant="outline">{r.status}</Badge>
              <span className="text-xs text-muted-foreground">
                {r.roleName}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{r.reason}</p>
            {r.problems.length > 0 && (
              <Alert variant="destructive">
                <AlertDescription>{r.problems.join("; ")}</AlertDescription>
              </Alert>
            )}
            {r.gained.length > 0 && (
              <p className="text-xs">
                {t("seedChange.gained")}:{" "}
                <span className="font-mono">{r.gained.join(", ")}</span>
              </p>
            )}
            {r.lost.length > 0 && (
              <p className="text-xs">
                {t("seedChange.lost")}:{" "}
                <span className="font-mono">{r.lost.join(", ")}</span>
                <br />
                <span className="text-muted-foreground">
                  {t("seedChange.lostNote")}
                </span>
              </p>
            )}
            {patch?.id === r.id && (
              <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
                {patch.text}
              </pre>
            )}
            {canEdit && r.status !== "closed" && (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={r.problems.length > 0}
                  onClick={() =>
                    act(async () => {
                      const res = await exportReq.mutateAsync({ id: r.id })
                      setPatch({ id: r.id, text: res.data.patch ?? "" })
                    })
                  }
                >
                  {t("seedChange.export")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => act(() => closeReq.mutateAsync({ id: r.id }))}
                >
                  {t("seedChange.close")}
                </Button>
              </div>
            )}
            {r.status === "exported" && r.patch && patch?.id !== r.id && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPatch({ id: r.id, text: r.patch ?? "" })}
              >
                {t("seedChange.showPatch")}
              </Button>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
