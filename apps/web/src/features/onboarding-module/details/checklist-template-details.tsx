import { useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { ChecklistTemplateTypeBadge } from "../components/index.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useChecklistTemplate,
  useChecklistTemplateItemListQuery,
  useDeleteChecklistTemplateItemMutation,
  useOnboardingAbilities,
} from "../onboarding-api.js"
import type { ChecklistTemplateItemDto } from "../types.js"
import {
  ChecklistTemplateButton,
  ChecklistTemplateItemButton,
} from "../forms/index.js"

export type ChecklistTemplateDetailsProps = {
  orgId: string
  templateId: string
  /** The page decides how to navigate back to the templates list. */
  onBack: () => void
}

/**
 * Template editor (`/hr/checklists`, templates tab, SPEC §7): the
 * template header plus its items — items are nested rows under the
 * template, with no registry resource of their own (D-ONB-8).
 */
export function ChecklistTemplateDetails({
  orgId,
  templateId,
  onBack,
}: ChecklistTemplateDetailsProps) {
  const { t, i18n } = useTranslation("onboarding")
  const localeAr = i18n.language.startsWith("ar")
  const [itemToEdit, setItemToEdit] = useState<ChecklistTemplateItemDto | null>(
    null
  )
  const [itemToDelete, setItemToDelete] =
    useState<ChecklistTemplateItemDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { template, isLoading, isError } = useChecklistTemplate(
    orgId,
    templateId
  )
  const { items, total } = useChecklistTemplateItemListQuery(orgId, templateId)
  const abilities = useOnboardingAbilities(orgId)
  const {
    getChecklistTemplateTypeLabel,
    getChecklistItemOwnerRoleLabel,
    formatDateTime,
  } = useOnboardingLabels()
  const deleteItemMutation = useDeleteChecklistTemplateItemMutation(orgId)

  if (isLoading) return null
  if (isError || !template) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("checklistTemplate.details.notFound")}
      </p>
    )
  }

  const name = localeAr ? template.nameAr : template.nameEn
  const description = localeAr ? template.descriptionAr : template.descriptionEn

  const handleDeleteItem = async () => {
    if (!itemToDelete) return
    setActionError(null)
    try {
      await deleteItemMutation.mutateAsync({
        orgId,
        templateId,
        itemId: itemToDelete.id,
      })
      setItemToDelete(null)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("checklistTemplate.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">{name}</h1>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistTemplate.details.typeTitle")}
          </dt>
          <dd>
            <ChecklistTemplateTypeBadge
              type={template.type}
              label={getChecklistTemplateTypeLabel(template.type)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistTemplate.details.statusTitle")}
          </dt>
          <dd className="text-foreground">
            {template.isActive ? t("fields.isActive.label") : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistTemplate.details.createdAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(template.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistTemplate.details.updatedAt")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(template.updatedAt)}
          </dd>
        </div>
      </dl>

      {abilities.canUpdateTemplate ? (
        <div>
          <ChecklistTemplateButton orgId={orgId} template={template} />
        </div>
      ) : null}

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("checklistTemplate.details.itemsTitle")}
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">
            {total}
          </span>
          {abilities.canUpdateTemplate ? (
            <span className="ms-auto">
              <ChecklistTemplateItemButton
                orgId={orgId}
                templateId={templateId}
              />
            </span>
          ) : null}
        </div>

        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              {t("checklistTemplateItem.empty.title")}
            </p>
            <p>{t("checklistTemplateItem.empty.description")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              >
                <span className="font-medium text-foreground">
                  {localeAr ? item.titleAr : item.titleEn}
                </span>
                <span className="text-xs text-muted-foreground">
                  {getChecklistItemOwnerRoleLabel(item.ownerRole)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t("checklistTemplateItem.details.dueOffsetTitle")}:{" "}
                  {item.dueOffsetDays}
                </span>
                {item.isRequired ? (
                  <span className="text-xs text-muted-foreground">
                    {t("fields.isRequired.label")}
                  </span>
                ) : null}
                <span className="ms-auto flex flex-wrap gap-2">
                  {abilities.canUpdateTemplate ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setItemToEdit(item)}
                    >
                      <Pencil className="size-4" aria-hidden />
                      {t("actions.edit")}
                    </Button>
                  ) : null}
                  {abilities.canUpdateTemplate ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setItemToDelete(item)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                      {t("actions.delete")}
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {itemToEdit ? (
        <ChecklistTemplateItemButton
          orgId={orgId}
          templateId={templateId}
          item={itemToEdit}
          onDone={() => setItemToEdit(null)}
        />
      ) : null}

      <ConfirmDialog
        open={itemToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setItemToDelete(null)
            setActionError(null)
          }
        }}
        title={t("checklistTemplateItem.delete.title")}
        description={
          itemToDelete
            ? t("checklistTemplateItem.delete.description").replace(
                "{name}",
                localeAr ? itemToDelete.titleAr : itemToDelete.titleEn
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDeleteItem}
        isLoading={deleteItemMutation.isPending}
      />
    </div>
  )
}
