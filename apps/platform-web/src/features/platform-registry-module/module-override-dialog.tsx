import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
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
import { Textarea } from "@workspace/ui/components/textarea"

import {
  getPlatformListModuleOverridesQueryKey,
  usePlatformRemoveModuleOverride,
  usePlatformSetModuleOverride,
} from "@/api"

export interface ModuleOverrideTarget {
  /** Registry module key. */
  module: string
  /** Registry values, used as placeholders so the editor shows what it falls back to. */
  registryNameEn: string
  registryNameAr: string
  registryDescriptionEn: string
  registryDescriptionAr: string
  current: {
    nameEn: string | null
    nameAr: string | null
    descriptionEn: string | null
    descriptionAr: string | null
  } | null
}

const blank = (v: string) => (v.trim() === "" ? null : v.trim())

/** Edits the display name and description of one tenant module (PLATFORM-ADMIN-SPEC 6). */
export function ModuleOverrideDialog({
  target,
  onClose,
}: {
  target: ModuleOverrideTarget | null
  onClose: () => void
}) {
  if (!target) return null
  return <Form key={target.module} target={target} onClose={onClose} />
}

function Form({
  target,
  onClose,
}: {
  target: ModuleOverrideTarget
  onClose: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const save = usePlatformSetModuleOverride()
  const remove = usePlatformRemoveModuleOverride()
  const c = target.current
  const [nameEn, setNameEn] = useState(c?.nameEn ?? "")
  const [nameAr, setNameAr] = useState(c?.nameAr ?? "")
  const [descriptionEn, setDescriptionEn] = useState(c?.descriptionEn ?? "")
  const [descriptionAr, setDescriptionAr] = useState(c?.descriptionAr ?? "")
  const [error, setError] = useState<string | null>(null)

  const done = async () => {
    await queryClient.invalidateQueries({
      queryKey: getPlatformListModuleOverridesQueryKey(),
    })
    onClose()
  }
  const fail = (e: unknown) =>
    setError(parseApiError(e).message || t("auth.signIn.genericError"))

  const onSave = async () => {
    setError(null)
    try {
      await save.mutateAsync({
        data: {
          module: target.module,
          nameEn: blank(nameEn),
          nameAr: blank(nameAr),
          descriptionEn: blank(descriptionEn),
          descriptionAr: blank(descriptionAr),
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
      await remove.mutateAsync({ module: target.module })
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
            {t("registry.moduleOverride.title", { module: target.module })}
          </DialogTitle>
          <DialogDescription>
            {t("registry.moduleOverride.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="mo-en">{t("registry.moduleOverride.nameEn")}</Label>
            <Input
              id="mo-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder={target.registryNameEn}
              maxLength={80}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mo-ar">{t("registry.moduleOverride.nameAr")}</Label>
            <Input
              id="mo-ar"
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder={target.registryNameAr}
              maxLength={80}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mo-den">
              {t("registry.moduleOverride.descriptionEn")}
            </Label>
            <Textarea
              id="mo-den"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              maxLength={240}
              rows={2}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mo-dar">
              {t("registry.moduleOverride.descriptionAr")}
            </Label>
            <Textarea
              id="mo-dar"
              dir="rtl"
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              maxLength={240}
              rows={2}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("registry.moduleOverride.noPermission")}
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
              {t("registry.moduleOverride.reset")}
            </Button>
          )}
          <Button disabled={busy} onClick={onSave}>
            {t("registry.moduleOverride.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
