import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  SITE_SETTINGS_DEFAULTS,
  SITE_SETTINGS_KEY,
  type SiteSettingsDocument,
} from "@avuny/contracts/platform-admin"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import { useCurrentAdmin } from "@/features/platform-auth-module"
import {
  getPlatformGetSiteSettingsQueryKey,
  usePlatformGetSiteSettings,
  usePlatformPutSiteSettings,
} from "@/api"

/**
 * The landing's global settings: brand, contact, social links, navigation, footer and the default
 * SEO. Every field here is one the typed contract in @avuny/contracts allows, so the screen cannot
 * write a key the server would refuse.
 */
export function SiteSettings() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canUpdate = hasPermission("update:platform-site")
  const [draft, setDraft] = useState<SiteSettingsDocument | null>(null)
  const [error, setError] = useState<string | null>(null)

  const query = usePlatformGetSiteSettings()
  const save = usePlatformPutSiteSettings({
    mutation: {
      onSuccess: () => {
        setDraft(null)
        void queryClient.invalidateQueries({
          queryKey: getPlatformGetSiteSettingsQueryKey(),
        })
      },
      onError: (cause) =>
        setError(parseApiError(cause).message ?? "Request failed"),
    },
  })

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  // Fail closed: a settings save replaces the document, so a failed load must not look like defaults
  // a save would then write over the real settings.
  if (query.isError) {
    return (
      <div className="space-y-3">
        <h1 className="text-lg font-semibold text-foreground">
          {t("site.settings.title")}
        </h1>
        <Alert variant="destructive">
          <AlertDescription>{t("site.settings.loadFailed")}</AlertDescription>
        </Alert>
      </div>
    )
  }

  const stored = query.data?.data?.find((item) => item.key === SITE_SETTINGS_KEY)
  const saved = (stored?.data as SiteSettingsDocument | undefined) ?? {
    ...SITE_SETTINGS_DEFAULTS,
    version: 1 as const,
  }
  const doc = draft ?? saved
  const set = (next: Partial<SiteSettingsDocument>) =>
    setDraft({ ...doc, ...next })

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold text-foreground">
        {t("site.settings.title")}
      </h1>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">{t("site.settings.brand")}</h2>
        <LocalizedField
          label={t("site.settings.brandName")}
          value={doc.brand.name}
          disabled={!canUpdate}
          onChange={(name) => set({ brand: { ...doc.brand, name } })}
        />
        <LocalizedField
          label={t("site.settings.tagline")}
          value={doc.brand.tagline}
          disabled={!canUpdate}
          onChange={(tagline) => set({ brand: { ...doc.brand, tagline } })}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">{t("site.settings.contact")}</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">{t("site.settings.email")}</Label>
            <Input
              value={doc.contact.email ?? ""}
              disabled={!canUpdate}
              onChange={(event) =>
                set({
                  contact: { ...doc.contact, email: event.target.value || null },
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("site.settings.phone")}</Label>
            <Input
              value={doc.contact.phone ?? ""}
              disabled={!canUpdate}
              onChange={(event) =>
                set({
                  contact: { ...doc.contact, phone: event.target.value || null },
                })
              }
            />
          </div>
        </div>
        <LocalizedField
          label={t("site.settings.address")}
          value={doc.contact.address}
          disabled={!canUpdate}
          onChange={(address) => set({ contact: { ...doc.contact, address } })}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">{t("site.settings.seo")}</h2>
        <LocalizedField
          label={t("site.settings.seoTitle")}
          value={doc.defaultSeo.title}
          disabled={!canUpdate}
          onChange={(title) => set({ defaultSeo: { ...doc.defaultSeo, title } })}
        />
        <LocalizedField
          label={t("site.settings.seoDescription")}
          value={doc.defaultSeo.description}
          disabled={!canUpdate}
          onChange={(description) =>
            set({ defaultSeo: { ...doc.defaultSeo, description } })
          }
        />
      </section>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!canUpdate || draft === null || save.isPending}
          onClick={() => save.mutate({ key: SITE_SETTINGS_KEY, data: { data: doc } })}
        >
          {save.isPending ? t("site.settings.saving") : t("site.settings.save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={draft === null || save.isPending}
          onClick={() => setDraft(null)}
        >
          {t("site.settings.discard")}
        </Button>
      </div>
    </div>
  )
}

function LocalizedField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: { en?: string; ar?: string }
  disabled: boolean
  onChange: (next: { en?: string; ar?: string }) => void
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <Input
          placeholder="en"
          value={value.en ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, en: event.target.value })}
        />
        <Input
          placeholder="ar"
          dir="rtl"
          value={value.ar ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, ar: event.target.value })}
        />
      </div>
    </div>
  )
}
