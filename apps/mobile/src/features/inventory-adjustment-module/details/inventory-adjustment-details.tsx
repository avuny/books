import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMyPermissions } from '../../permissions-module/permissions-api';
import { hasPermission } from '../../permissions-module/lib/permissions';
import {
  useAdjustment,
  useCancelAdjustmentMutation,
  useConfirmAdjustmentMutation,
} from '../inventory-adjustment-api';
import {
  InventoryAdjustmentDetailsView,
  type InventoryAdjustmentDetailsViewCopy,
} from './inventory-adjustment-details-view';

export type InventoryAdjustmentDetailsProps = {
  orgId: string;
  adjustmentId: string;
  onBack?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Confirm and cancel are offered only for DRAFT adjustments;
 * confirming posts the stock movement + journal entry server-side.
 * Server errors surface through the view's error state on refetch failure;
 * a failed confirm/cancel leaves the dialog closed and the draft visible
 * (the mutation error is not swallowed — see the `errorMessage` on the
 * next render via `isError`).
 */
export function InventoryAdjustmentDetails({
  orgId,
  adjustmentId,
  onBack,
}: InventoryAdjustmentDetailsProps) {
  const { t, i18n } = useTranslation(['inventory-adjustment', 'common']);
  const { adjustment, isLoading, isError, refetch } = useAdjustment(orgId, adjustmentId);
  const confirmMutation = useConfirmAdjustmentMutation(orgId);
  const cancelMutation = useCancelAdjustmentMutation(orgId);
  // Confirm / cancel are offered only to callers holding the keys
  // the server routes check (`confirm:inventory-adjustment`,
  // `cancel:inventory-adjustment`). Fail closed while loading.
  const { data: permissions } = useMyPermissions(orgId);
  const canConfirmPermission = hasPermission(
    permissions,
    'confirm:inventory-adjustment',
  );
  const canCancelPermission = hasPermission(
    permissions,
    'cancel:inventory-adjustment',
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
      new Date(iso),
    );

  const copy: InventoryAdjustmentDetailsViewCopy = {
    backLabel: t('inventory-adjustment:actions.backToList'),
    statusLabel: adjustment
      ? t(`inventory-adjustment:labels.status.${adjustment.status}`, {
          defaultValue: adjustment.status,
        })
      : '',
    referenceLabel: t('inventory-adjustment:fields.referenceNumber'),
    dateLabel: t('inventory-adjustment:fields.date'),
    warehouseLabel: t('inventory-adjustment:fields.warehouse'),
    reasonLabel: t('inventory-adjustment:fields.reason'),
    descriptionLabel: t('inventory-adjustment:fields.description'),
    createdByLabel: t('inventory-adjustment:details.createdBy'),
    createdAtLabel: t('inventory-adjustment:details.createdAt'),
    confirmedByLabel: t('inventory-adjustment:details.confirmedBy'),
    confirmedAtLabel: t('inventory-adjustment:details.confirmedAt'),
    stockMovementLabel: t('inventory-adjustment:details.stockMovement'),
    journalEntryLabel: t('inventory-adjustment:details.journalEntry'),
    linesTitle: t('inventory-adjustment:details.linesSummary'),
    linesEmpty: t('inventory-adjustment:details.noItems'),
    locationLabel: t('inventory-adjustment:fields.location'),
    systemQuantityLabel: t('inventory-adjustment:fields.systemQuantity'),
    countedQuantityLabel: t('inventory-adjustment:fields.countedQuantity'),
    differenceLabel: t('inventory-adjustment:fields.difference'),
    unitCostLabel: t('inventory-adjustment:fields.unitCost'),
    notesLabel: t('inventory-adjustment:fields.notes'),
    confirmLabel: t('inventory-adjustment:actions.confirm'),
    cancelLabel: t('inventory-adjustment:actions.cancel'),
    confirmTitle: t('inventory-adjustment:actions.confirmTitle'),
    confirmDescription: t('inventory-adjustment:actions.confirmDescription'),
    cancelTitle: t('inventory-adjustment:actions.cancelTitle'),
    cancelDescription: t('inventory-adjustment:actions.cancelDescription'),
    dialogConfirmLabel: t('inventory-adjustment:actions.confirm'),
    dialogCancelLabel: t('common:actions.cancel', 'Cancel'),
    pendingPostingLabel: t('inventory-adjustment:details.pendingPosting'),
    retryLabel: t('common:actions.retry'),
    errorMessage: t('common:errors.generic'),
    noneLabel: t('common:labels.none'),
  };

  return (
    <InventoryAdjustmentDetailsView
      adjustment={adjustment}
      isLoading={isLoading}
      isError={isError || confirmMutation.isError || cancelMutation.isError}
      copy={copy}
      createdAt={adjustment ? formatDate(adjustment.createdAt) : ''}
      confirmedAt={adjustment?.confirmedAt ? formatDate(adjustment.confirmedAt) : ''}
      onBack={onBack}
      onRetry={() => refetch()}
      onConfirm={
        adjustment?.status === 'DRAFT' && canConfirmPermission
          ? () => confirmMutation.mutate(adjustmentId)
          : undefined
      }
      onCancel={
        adjustment?.status === 'DRAFT' && canCancelPermission
          ? () => cancelMutation.mutate(adjustmentId)
          : undefined
      }
      isConfirming={confirmMutation.isPending}
      isCancelling={cancelMutation.isPending}
      confirmOpen={confirmOpen}
      onConfirmOpenChange={setConfirmOpen}
      cancelOpen={cancelOpen}
      onCancelOpenChange={setCancelOpen}
    />
  );
}
