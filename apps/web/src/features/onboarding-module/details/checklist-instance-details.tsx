import { useState } from "react"
import { Trash2, X } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  AssetHandoverStatusBadge,
  ChecklistInstanceItemStatusBadge,
  ChecklistInstanceStatusBadge,
} from "../components/index.js"
import {
  canCancelChecklistInstance,
  canCompleteAssetHandover,
  canCompleteChecklistInstanceItem,
  canDeleteChecklistInstance,
  canReopenChecklistInstanceItem,
  canSkipChecklistInstanceItem,
} from "../lib/onboarding-transitions.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useAssetHandoverListQuery,
  useChecklistInstance,
  useChecklistInstanceItemListQuery,
  useDeleteChecklistInstanceMutation,
  useOnboardingAbilities,
  useTemplateNames,
} from "../onboarding-api.js"
import type { ChecklistInstanceItemDto } from "../types.js"
import {
  AssetHandoverButton,
  CancelChecklistInstanceDialog,
  ChecklistInstanceButton,
  CompleteAssetHandoverDialog,
  CompleteChecklistInstanceItemDialog,
  ReopenChecklistInstanceItemDialog,
  SkipChecklistInstanceItemDialog,
} from "../forms/index.js"

export type ChecklistInstanceDetailsProps = {
  orgId: string
  checklistInstanceId: string
  /** The route decides how to navigate back to the checklists list. */
  onBack: () => void
}

/**
 * Checklist detail (`/hr/checklists/$checklistInstanceId`, SPEC §7):
 * the instance header, its snapshot items (complete / skip / reopen)
 * and its asset handovers. Completing a checklist never terminates
 * the employee (SPEC R4) — termination stays the separate permissioned
 * employee action.
 */
export function ChecklistInstanceDetails({
  orgId,
  checklistInstanceId,
  onBack,
}: ChecklistInstanceDetailsProps) {
  const { t, i18n } = useTranslation("onboarding")
  const localeAr = i18n.language.startsWith("ar")
  const [itemToComplete, setItemToComplete] =
    useState<ChecklistInstanceItemDto | null>(null)
  const [itemToSkip, setItemToSkip] = useState<ChecklistInstanceItemDto | null>(
    null,
  )
  const [itemToReopen, setItemToReopen] =
    useState<ChecklistInstanceItemDto | null>(null)
  const [handoverToComplete, setHandoverToComplete] = useState<string | null>(
    null,
  )
  const [showCancel, setShowCancel] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { instance, isLoading, isError } = useChecklistInstance(
    orgId,
    checklistInstanceId,
  )
  const { items, total: itemTotal } = useChecklistInstanceItemListQuery(
    orgId,
    checklistInstanceId,
  )
  const { handovers } = useAssetHandoverListQuery(orgId, checklistInstanceId)
  const abilities = useOnboardingAbilities(orgId)
  const {
    getChecklistInstanceStatusLabel,
    getChecklistInstanceItemStatusLabel,
    getChecklistItemOwnerRoleLabel,
    getAssetHandoverStatusLabel,
    formatDate,
    formatDateTime,
  } = useOnboardingLabels()
  const { getTemplateName } = useTemplateNames(orgId)
  const deleteMutation = useDeleteChecklistInstanceMutation(orgId)

  if (isLoading) return null
  if (isError || !instance) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("checklistInstance.details.notFound")}
      </p>
    )
  }

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, instanceId: instance.id })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("checklistInstance.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">
          {instance.employeeName ?? t("table.unknownEmployee")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {getTemplateName(instance.templateId) ?? t("table.unknownTemplate")}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistInstance.details.statusTitle")}
          </dt>
          <dd>
            <ChecklistInstanceStatusBadge
              status={instance.status}
              label={getChecklistInstanceStatusLabel(instance.status)}
            />
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistInstance.details.progressTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {/* Progress counts finished items: a skipped item is done,
                so a COMPLETED instance with a skipped item reads 2/2. */}
            {instance.completedItems + instance.skippedItems}/
            {instance.totalItems}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistInstance.details.startDate")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDate(instance.startDate)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("checklistInstance.details.dueDate")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {instance.dueDate ? formatDate(instance.dueDate) : "—"}
          </dd>
        </div>
        {instance.completedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("checklistInstance.details.completedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(instance.completedAt)}
            </dd>
          </div>
        ) : null}
      </dl>

      {instance.notes ? (
        <div className="rounded-md border p-3">
          <h2 className="text-sm font-medium text-foreground">
            {t("checklistInstance.details.notesTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{instance.notes}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateInstance ? (
          <ChecklistInstanceButton orgId={orgId} instance={instance} />
        ) : null}
        {abilities.canCancelInstance &&
        canCancelChecklistInstance(instance.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowCancel(true)}
          >
            <X className="size-4" aria-hidden />
            {t("actions.cancel")}
          </Button>
        ) : null}
        {abilities.canDeleteInstance &&
        canDeleteChecklistInstance(instance.status) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {t("actions.delete")}
          </Button>
        ) : null}
      </div>

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("checklistInstance.details.itemsTitle")}
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">
            {itemTotal}
          </span>
        </div>
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {t("checklistTemplateItem.empty.title")}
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
                <ChecklistInstanceItemStatusBadge
                  status={item.status}
                  label={getChecklistInstanceItemStatusLabel(item.status)}
                />
                <span className="text-xs text-muted-foreground">
                  {getChecklistItemOwnerRoleLabel(item.ownerRole)}
                </span>
                {item.dueDate ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDate(item.dueDate)}
                  </span>
                ) : null}
                {item.note ? (
                  <span className="w-full text-xs text-muted-foreground">
                    {item.note}
                  </span>
                ) : null}
                <span className="ms-auto flex flex-wrap gap-2">
                  {abilities.canCompleteItem &&
                  canCompleteChecklistInstanceItem(item.status) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setItemToComplete(item)}
                    >
                      {t("actions.completeItem")}
                    </Button>
                  ) : null}
                  {abilities.canSkipItem &&
                  canSkipChecklistInstanceItem(item.status) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setItemToSkip(item)}
                    >
                      {t("actions.skip")}
                    </Button>
                  ) : null}
                  {abilities.canReopenItem &&
                  canReopenChecklistInstanceItem(item.status) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setItemToReopen(item)}
                    >
                      {t("actions.reopen")}
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("checklistInstance.details.handoversTitle")}
          </h2>
          {abilities.canCreateHandover ? (
            <span className="ms-auto">
              <AssetHandoverButton orgId={orgId} instanceId={instance.id} />
            </span>
          ) : null}
        </div>
        {handovers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              {t("assetHandover.empty.title")}
            </p>
            <p>{t("assetHandover.empty.description")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {handovers.map((handover) => (
              <li
                key={handover.id}
                className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              >
                <span className="font-medium text-foreground tabular-nums">
                  {handover.assetId}
                </span>
                <AssetHandoverStatusBadge
                  status={handover.status}
                  label={getAssetHandoverStatusLabel(handover.status)}
                />
                {handover.note ? (
                  <span className="text-xs text-muted-foreground">
                    {handover.note}
                  </span>
                ) : null}
                <span className="ms-auto flex flex-wrap gap-2">
                  {abilities.canCompleteHandover &&
                  canCompleteAssetHandover(handover.status) ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setHandoverToComplete(handover.id)}
                    >
                      {t("actions.complete")}
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {itemToComplete ? (
        <CompleteChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={instance.id}
          item={itemToComplete}
          open
          onOpenChange={(open) => {
            if (!open) setItemToComplete(null)
          }}
        />
      ) : null}
      {itemToSkip ? (
        <SkipChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={instance.id}
          item={itemToSkip}
          open
          onOpenChange={(open) => {
            if (!open) setItemToSkip(null)
          }}
        />
      ) : null}
      {itemToReopen ? (
        <ReopenChecklistInstanceItemDialog
          orgId={orgId}
          instanceId={instance.id}
          itemId={itemToReopen.id}
          open
          onOpenChange={(open) => {
            if (!open) setItemToReopen(null)
          }}
        />
      ) : null}
      {handoverToComplete ? (
        <CompleteAssetHandoverDialog
          orgId={orgId}
          instanceId={instance.id}
          handoverId={handoverToComplete}
          open
          onOpenChange={(open) => {
            if (!open) setHandoverToComplete(null)
          }}
          onSuccess={() => setHandoverToComplete(null)}
        />
      ) : null}
      <CancelChecklistInstanceDialog
        orgId={orgId}
        instanceId={instance.id}
        open={showCancel}
        onOpenChange={setShowCancel}
        onSuccess={() => setShowCancel(false)}
      />
      <ConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("checklistInstance.delete.title")}
        description={t("checklistInstance.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  )
}
