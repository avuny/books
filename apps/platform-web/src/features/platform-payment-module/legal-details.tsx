import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  getPlatformGetLegalDetailsQueryKey,
  usePlatformGetLegalDetails,
  usePlatformSetLegalDetails,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

const FIELDS = [
  "legalName",
  "taxNumber",
  "address",
  "email",
  "phone",
  "footerNote",
] as const
type Form = Record<(typeof FIELDS)[number], string>
const EMPTY: Form = {
  legalName: "",
  taxNumber: "",
  address: "",
  email: "",
  phone: "",
  footerNote: "",
}

function Editor({
  initial,
  canEdit,
  onDone,
  onError,
}: {
  initial: Form
  canEdit: boolean
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const save = usePlatformSetLegalDetails()
  const [form, setForm] = useState<Form>(initial)

  const submit = async () => {
    const data = Object.fromEntries(
      FIELDS.map((k) => [k, form[k].trim()]).filter(([, v]) => v)
    ) as Partial<Form>
    try {
      await save.mutateAsync({ data })
      void queryClient.invalidateQueries({
        queryKey: getPlatformGetLegalDetailsQueryKey(),
      })
      onDone(t("payments.legal.saved"))
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="max-w-xl space-y-2 rounded-md border p-4">
      <h2 className="text-sm font-semibold">{t("payments.legal.title")}</h2>
      <p className="text-xs text-muted-foreground">
        {t("payments.legal.help")}
      </p>
      {FIELDS.map((k) => (
        <Input
          key={k}
          value={form[k]}
          disabled={!canEdit}
          placeholder={t(`payments.legal.${k}`)}
          aria-label={t(`payments.legal.${k}`)}
          onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
        />
      ))}
      {canEdit && (
        <Button size="sm" disabled={save.isPending} onClick={submit}>
          {t("payments.legal.save")}
        </Button>
      )}
    </div>
  )
}

/** Legal details printed on buyer receipts, edited as data (S7-03). */
export function LegalDetails(props: {
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { hasPermission } = useCurrentAdmin()
  const query = usePlatformGetLegalDetails()
  if (query.isPending) return null
  return (
    <Editor
      initial={{ ...EMPTY, ...(query.data?.data.details ?? {}) }}
      canEdit={hasPermission("update:platform-payment-provider")}
      {...props}
    />
  )
}
