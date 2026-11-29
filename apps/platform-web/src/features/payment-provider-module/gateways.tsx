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

import {
  getPlatformListPaymentProvidersQueryKey,
  usePlatformCreatePaymentProvider,
  usePlatformListPaymentProviders,
  usePlatformUpdatePaymentProvider,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

const csv = (v: string) =>
  v
    .split(",")
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean)

interface Gateway {
  id: string
  code: string
  name: string
  environment: "test" | "live"
  isEnabled: boolean
  sort: number
  countries: string[]
  currencies: string[]
  secretRef: string | null
  secretStatus: "configured" | "missing"
}

function GatewayRow({
  g,
  canEdit,
  onSaved,
  onError,
}: {
  g: Gateway
  canEdit: boolean
  onSaved: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const update = usePlatformUpdatePaymentProvider()
  const [name, setName] = useState(g.name)
  const [sort, setSort] = useState(String(g.sort))
  const [countries, setCountries] = useState(g.countries.join(", "))
  const [currencies, setCurrencies] = useState(g.currencies.join(", "))
  const [secretRef, setSecretRef] = useState(g.secretRef ?? "")
  const [reason, setReason] = useState("")

  const save = async (patch: Record<string, unknown>, done: string) => {
    try {
      await update.mutateAsync({
        providerId: g.id,
        data: { ...patch, ...(reason.trim() ? { reason } : {}) },
      })
      onSaved(done)
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{g.name}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {g.code}
        </span>
        <Badge variant="outline">{g.environment}</Badge>
        <Badge variant={g.isEnabled ? "secondary" : "outline"}>
          {g.isEnabled ? t("gateways.enabled") : t("gateways.disabled")}
        </Badge>
        <Badge
          variant={g.secretStatus === "configured" ? "secondary" : "outline"}
        >
          {t(`gateways.secret.${g.secretStatus}`)}
        </Badge>
      </div>
      {canEdit && (
        <div className="grid max-w-2xl gap-2 sm:grid-cols-2">
          <div>
            <Label>{t("gateways.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>{t("gateways.sort")}</Label>
            <Input
              type="number"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            />
          </div>
          <div>
            <Label>{t("gateways.countries")}</Label>
            <Input
              value={countries}
              onChange={(e) => setCountries(e.target.value)}
              placeholder="EG, SA"
            />
          </div>
          <div>
            <Label>{t("gateways.currencies")}</Label>
            <Input
              value={currencies}
              onChange={(e) => setCurrencies(e.target.value)}
              placeholder="EGP, USD"
            />
          </div>
          <div className="sm:col-span-2">
            <Label>{t("gateways.secretRef")}</Label>
            <Input
              value={secretRef}
              onChange={(e) => setSecretRef(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("gateways.secretNote")}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Label>{t("gateways.reason")}</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button
              size="sm"
              disabled={update.isPending || !name.trim()}
              onClick={() =>
                save(
                  {
                    name,
                    sort: Number(sort) || 0,
                    countries: csv(countries),
                    currencies: csv(currencies),
                    secretRef: secretRef.trim() ? secretRef.trim() : null,
                  },
                  t("gateways.saved")
                )
              }
            >
              {t("gateways.save")}
            </Button>
            <Button
              size="sm"
              variant={g.isEnabled ? "destructive" : "outline"}
              disabled={update.isPending}
              onClick={() =>
                save(
                  { isEnabled: !g.isEnabled },
                  g.isEnabled
                    ? t("gateways.nowDisabled")
                    : t("gateways.nowEnabled")
                )
              }
            >
              {g.isEnabled ? t("gateways.disable") : t("gateways.enable")}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Payment gateways: enable per environment, countries, currencies, order, secret status (A5-04, Q25). */
export function Gateways() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-payment-provider")
  const query = usePlatformListPaymentProviders()
  const create = usePlatformCreatePaymentProvider()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [environment, setEnvironment] = useState<"test" | "live">("test")

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: getPlatformListPaymentProvidersQueryKey(),
    })
  const saved = (m: string) => {
    setError(null)
    setMessage(m)
    void refresh()
  }
  const failed = (m: string) => {
    setMessage(null)
    setError(m)
  }

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }
  const items = (query.data?.data.items ?? []) as Gateway[]

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("gateways.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("gateways.description")}
        </p>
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
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("gateways.none")}</p>
      )}
      {items.map((g) => (
        <GatewayRow
          key={g.id}
          g={g}
          canEdit={canEdit}
          onSaved={saved}
          onError={failed}
        />
      ))}
      {canEdit && (
        <div className="max-w-md space-y-2 rounded-md border p-4">
          <h2 className="text-sm font-medium">{t("gateways.add")}</h2>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="paymob, stripe, manual"
          />
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("gateways.name")}
          />
          <NativeSelect
            value={environment}
            onChange={(e) => setEnvironment(e.target.value as "test" | "live")}
          >
            <NativeSelectOption value="test">test</NativeSelectOption>
            <NativeSelectOption value="live">live</NativeSelectOption>
          </NativeSelect>
          <Button
            size="sm"
            disabled={!code.trim() || !name.trim() || create.isPending}
            onClick={async () => {
              try {
                await create.mutateAsync({
                  data: {
                    code: code.trim(),
                    name: name.trim(),
                    environment,
                    sort: 0,
                    countries: [],
                    currencies: [],
                    secretRef: null,
                    config: {},
                  },
                })
                setCode("")
                setName("")
                saved(t("gateways.created"))
              } catch (e) {
                failed(
                  parseApiError(e).message || t("auth.signIn.genericError")
                )
              }
            }}
          >
            {t("gateways.add")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t("gateways.addNote")}
          </p>
        </div>
      )}
    </div>
  )
}
