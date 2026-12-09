import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { QueryError } from "@/components/query-status"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import {
  getPlatformGetUserQueryKey,
  getPlatformListUsersQueryKey,
  usePlatformDisableUser,
  usePlatformEnableUser,
  usePlatformGetUser,
  usePlatformRevokeUserSessions,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

/** One tenant user, with disable, enable and revoke sessions (A4-03). No secret is ever shown. */
export function UserDetail({ userId }: { userId: string }) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const query = usePlatformGetUser(userId)
  const disable = usePlatformDisableUser()
  const enable = usePlatformEnableUser()
  const revoke = usePlatformRevokeUserSessions()
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const u = query.data?.data

  if (query.isError) {
    return (
      <QueryError
        message={t("users.notFound")}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (query.isPending || !u) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  const run = async (fn: () => Promise<string>) => {
    setError(null)
    setMessage(null)
    try {
      setMessage(await fn())
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getPlatformGetUserQueryKey(userId),
        }),
        queryClient.invalidateQueries({
          queryKey: getPlatformListUsersQueryKey(),
        }),
      ])
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }
  const canDisable = hasPermission("disable:platform-user")
  const canRevoke = hasPermission("revoke_sessions:platform-user")
  const busy = disable.isPending || enable.isPending || revoke.isPending

  return (
    <div className="space-y-6">
      <Link
        to="/users"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" />
        {t("users.title")}
      </Link>
      <div>
        <h1 className="text-lg font-semibold text-foreground">{u.name}</h1>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{u.email}</span>
          <Badge variant={u.status === "active" ? "secondary" : "outline"}>
            {u.status}
          </Badge>
        </div>
        {u.suspendedReason && (
          <p className="text-sm text-muted-foreground">
            {t("users.detail.reason")}: {u.suspendedReason}
          </p>
        )}
      </div>

      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-medium">{t("users.detail.identifiers")}</h2>
        <ul className="space-y-1 text-sm">
          {u.identifiers.map((i) => (
            <li key={`${i.type}-${i.value}`}>
              <span className="text-muted-foreground">{i.type}</span> {i.value}
              {i.isPrimary && (
                <Badge variant="outline" className="ml-2">
                  {t("users.detail.primary")}
                </Badge>
              )}
              {!i.verified && i.type !== "username" && (
                <Badge variant="outline" className="ml-2">
                  {t("users.detail.unverified")}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">{t("users.detail.memberships")}</h2>
        {u.memberships.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("users.detail.noMemberships")}
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {u.memberships.map((m) => (
              <li key={m.organizationId}>
                <Link
                  to="/organizations/$orgId"
                  params={{ orgId: m.organizationId }}
                  className="hover:underline"
                >
                  {m.organizationName}
                </Link>{" "}
                <span className="text-muted-foreground">
                  {m.type}
                  {m.roles.length ? `, ${m.roles.join(", ")}` : ""}
                  {m.isActive ? "" : `, ${t("users.detail.inactive")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">{t("users.detail.activity")}</h2>
        <p className="text-sm">
          {t("users.detail.activeSessions", { count: u.activeSessions })}.{" "}
          {t("users.columns.lastSignIn")}:{" "}
          {u.lastSignInAt ? u.lastSignInAt.slice(0, 16).replace("T", " ") : "-"}
        </p>
        {canRevoke && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy || u.activeSessions === 0}
            onClick={() =>
              run(async () => {
                const res = await revoke.mutateAsync({ userId })
                return t("users.detail.revoked", { count: res.data.revoked })
              })
            }
          >
            {t("users.detail.revokeSessions")}
          </Button>
        )}
      </section>

      {canDisable && (
        <section className="space-y-2">
          {u.status === "suspended" ? (
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await enable.mutateAsync({ userId })
                  return t("users.detail.enabled")
                })
              }
            >
              {t("users.detail.enable")}
            </Button>
          ) : (
            <div className="max-w-md space-y-2">
              <Label htmlFor="disable-reason">{t("users.detail.reason")}</Label>
              <Input
                id="disable-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                variant="destructive"
                disabled={busy || !reason.trim()}
                onClick={() =>
                  run(async () => {
                    await disable.mutateAsync({ userId, data: { reason } })
                    setReason("")
                    return t("users.detail.disabled")
                  })
                }
              >
                {t("users.detail.disable")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {t("users.detail.disableNote")}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
