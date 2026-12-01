import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import {
  getPlatformListSidebarOverridesQueryKey,
  usePlatformRemoveSidebarOverride,
  usePlatformSetSidebarOverride,
} from "@/api"

export interface OverrideTarget {
  kind: "heading" | "option"
  name: string
  registryLabel: string
  current: {
    labelEn: string | null
    labelAr: string | null
    icon: string | null
    sortOrder: number | null
    hidden: boolean | null
    groupName?: string | null
  } | null
  /** Registry headings an option can be moved under (name and label). */
  groups?: { name: string; label: string }[]
}

const blank = (v: string) => (v.trim() === "" ? null : v.trim())

/** Edits label (en, ar), icon, order and hidden for one sidebar key (A3-02). */
export function SidebarOverrideDialog({
  target,
  onClose,
}: {
  target: OverrideTarget | null
  onClose: () => void
}) {
  if (!target) return null
  return (
    <Form
      key={`${target.kind}:${target.name}`}
      target={target}
      onClose={onClose}
    />
  )
}

function Form({
  target,
  onClose,
}: {
  target: OverrideTarget
  onClose: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const save = usePlatformSetSidebarOverride()
  const remove = usePlatformRemoveSidebarOverride()
  const c = target.current
  const [labelEn, setLabelEn] = useState(c?.labelEn ?? "")
  const [labelAr, setLabelAr] = useState(c?.labelAr ?? "")
  const [icon, setIcon] = useState(c?.icon ?? "")
  const [sortOrder, setSortOrder] = useState(c?.sortOrder?.toString() ?? "")
  const [hidden, setHidden] = useState(c?.hidden ?? false)
  const [groupName, setGroupName] = useState(c?.groupName ?? "")
  const [error, setError] = useState<string | null>(null)

  const done = async () => {
    await queryClient.invalidateQueries({
      queryKey: getPlatformListSidebarOverridesQueryKey(),
    })
    onClose()
  }
  const fail = (e: unknown) =>
    setError(parseApiError(e).message || t("auth.signIn.genericError"))

  const onSave = async () => {
    setError(null)
    const order = sortOrder.trim() === "" ? null : Number(sortOrder)
    if (order !== null && (!Number.isInteger(order) || order < 0)) {
      setError(t("registry.override.orderInvalid"))
      return
    }
    try {
      await save.mutateAsync({
        data: {
          kind: target.kind,
          name: target.name,
          labelEn: blank(labelEn),
          labelAr: blank(labelAr),
          icon: blank(icon),
          sortOrder: order,
          hidden: hidden ? true : null,
          groupName: groupName === "" ? null : groupName,
        },
      })
      await done()
    } catch (e) {
      fail(e)
    }
  }

  const onReset = async () => {
    setError(null)
    try {
      await remove.mutateAsync({ kind: target.kind, name: target.name })
      await done()
    } catch (e) {
      fail(e)
    }
  }

  const busy = save.isPending || remove.isPending

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("registry.override.title", { name: target.registryLabel })}
          </DialogTitle>
          <DialogDescription>
            {t("registry.override.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ov-en">{t("registry.override.labelEn")}</Label>
            <Input
              id="ov-en"
              value={labelEn}
              onChange={(e) => setLabelEn(e.target.value)}
              placeholder={target.registryLabel}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-ar">{t("registry.override.labelAr")}</Label>
            <Input
              id="ov-ar"
              dir="rtl"
              value={labelAr}
              onChange={(e) => setLabelAr(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-icon">{t("registry.override.icon")}</Label>
            <Input
              id="ov-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ov-order">{t("registry.override.order")}</Label>
            <Input
              id="ov-order"
              inputMode="numeric"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("registry.override.orderHint")}
            </p>
          </div>
          {target.kind === "option" && target.groups && (
            <div className="space-y-1">
              <Label htmlFor="ov-group">{t("registry.override.group")}</Label>
              <NativeSelect
                id="ov-group"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              >
                <NativeSelectOption value="">
                  {t("registry.override.groupDefault")}
                </NativeSelectOption>
                {target.groups.map((g) => (
                  <NativeSelectOption key={g.name} value={g.name}>
                    {g.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">
                {t("registry.override.groupHint")}
              </p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Checkbox
              id="ov-hidden"
              checked={hidden}
              onCheckedChange={(v) => setHidden(v === true)}
            />
            <Label htmlFor="ov-hidden">{t("registry.override.hidden")}</Label>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("registry.override.noPermission")}
          </p>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <DialogFooter>
          {c && (
            <Button variant="outline" disabled={busy} onClick={onReset}>
              {t("registry.override.reset")}
            </Button>
          )}
          <Button disabled={busy} onClick={onSave}>
            {t("registry.override.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
