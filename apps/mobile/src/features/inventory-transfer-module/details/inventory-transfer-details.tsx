import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMyPermissions } from '../../permissions-module/permissions-api';
import { hasPermission } from '../../permissions-module/lib/permissions';
import {
  useCancelTransferMutation,
  useCloseShortTransferMutation,
  useDispatchTransferMutation,
  useReceiveTransferMutation,
  useReturnTransferMutation,
  useReverseTransferMutation,
  useTransfer,
} from '../inventory-transfer-api';
import {
  canCancelTransfer,
  canDispatchTransfer,
  canReceiveTransfer,
  canReverseTransfer,
  canSettleTransfer,
  pendingReceiveLines,
} from '../lib/transfer-progress';
import {
  InventoryTransferDetailsView,
  type InventoryTransferDetailsViewCopy,
  type InventoryTransferDetailsViewProps,
} from './inventory-transfer-details-view';

export type InventoryTransferDetailsProps = {
  orgId: string;
  transferId: string;
  onBack?: () => void;
};

/**
 * Container: calls hooks and builds already-translated `copy`; the view is
 * pure. Actions follow the server lifecycle and are gated by transfer
 * status + pending quantities; the server still enforces every
 * permission and state rule. "Receive" takes everything still in
 * transit at the lines' destinations (see `pendingReceiveLines`).
 * The `inventory-transfer` locale has no details/actions sections, so
 * those strings use `t(key, 'English fallback')`.
 */
export function InventoryTransferDetails({
  orgId,
  transferId,
  onBack,
}: InventoryTransferDetailsProps) {
  const { t, i18n } = useTranslation(['inventory-transfer', 'common']);
  const { transfer, isLoading, isError, refetch } = useTransfer(orgId, transferId);
  // Lifecycle actions are offered only to callers holding the keys
  // the server routes check (`dispatch` / `receive` / `return` /
  // `close_short` / `reverse` / `cancel` on `inventory-transfer`).
  // Fail closed while permissions load; the status gate ANDs with
  // the permission gate below.
  const { data: permissions } = useMyPermissions(orgId);
  const canDispatchPermission = hasPermission(
    permissions,
    'dispatch:inventory-transfer',
  );
  const canReceivePermission = hasPermission(
    permissions,
    'receive:inventory-transfer',
  );
  const canReturnPermission = hasPermission(
    permissions,
    'return:inventory-transfer',
  );
  const canCloseShortPermission = hasPermission(
    permissions,
    'close_short:inventory-transfer',
  );
  const canReversePermission = hasPermission(
    permissions,
    'reverse:inventory-transfer',
  );
  const canCancelPermission = hasPermission(
    permissions,
    'cancel:inventory-transfer',
  );
  const dispatchMutation = useDispatchTransferMutation(orgId);
  const receiveMutation = useReceiveTransferMutation(orgId);
  const returnMutation = useReturnTransferMutation(orgId);
  const closeShortMutation = useCloseShortTransferMutation(orgId);
  const reverseMutation = useReverseTransferMutation(orgId);
  const cancelMutation = useCancelTransferMutation(orgId);
  const [dialog, setDialog] =
    useState<InventoryTransferDetailsViewProps['dialog']>(null);

  const actionPending =
    dispatchMutation.isPending ||
    receiveMutation.isPending ||
    returnMutation.isPending ||
    closeShortMutation.isPending ||
    reverseMutation.isPending ||
    cancelMutation.isPending;
  const anyActionError =
    dispatchMutation.isError ||
    receiveMutation.isError ||
    returnMutation.isError ||
    closeShortMutation.isError ||
    reverseMutation.isError ||
    cancelMutation.isError;

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
      new Date(iso),
    );

  const copy: InventoryTransferDetailsViewCopy = {
    backLabel: t('inventory-transfer:ui.back'),
    statusLabel: transfer
      ? t(`inventory-transfer:labels.status.${transfer.status}`, {
          defaultValue: transfer.status,
        })
      : '',
    referenceLabel: t('inventory-transfer:ui.reference'),
    dateLabel: t('inventory-transfer:ui.date'),
    sourceLabel: t('inventory-transfer:ui.source'),
    destinationLabel: t('inventory-transfer:ui.destination'),
    descriptionLabel: t('inventory-transfer:ui.description', 'Description'),
    createdLabel: t('inventory-transfer:ui.created'),
    dispatchedLabel: t('inventory-transfer:ui.dispatched'),
    linesTitle: t('inventory-transfer:ui.lines'),
    linesEmpty: t('inventory-transfer:ui.noLines'),
    requestedLabel: t('inventory-transfer:ui.requested'),
    dispatchedQtyLabel: t('inventory-transfer:ui.dispatchedQty'),
    receivedLabel: t('inventory-transfer:ui.received'),
    pendingLabel: t('inventory-transfer:ui.pending'),
    eventsTitle: t('inventory-transfer:ui.events'),
    eventsEmpty: t('inventory-transfer:ui.noEvents'),
    getEventKindLabel: (kind: string) =>
      t(`inventory-transfer:labels.eventKind.${kind}`, { defaultValue: kind }),
    dispatchLabel: t('inventory-transfer:ui.dispatch'),
    dispatchTitle: t('inventory-transfer:ui.dispatchTitle'),
    dispatchDescription: t(
      'inventory-transfer:ui.dispatchDescription',
    ),
    receiveLabel: t('inventory-transfer:ui.receive'),
    receiveTitle: t('inventory-transfer:ui.receiveTitle'),
    receiveDescription: t(
      'inventory-transfer:ui.receiveDescription',
    ),
    returnLabel: t('inventory-transfer:ui.return'),
    returnTitle: t('inventory-transfer:ui.returnTitle'),
    returnDescription: t(
      'inventory-transfer:ui.returnDescription',
    ),
    closeShortLabel: t('inventory-transfer:ui.closeShort'),
    closeShortTitle: t('inventory-transfer:ui.closeShortTitle'),
    closeShortDescription: t(
      'inventory-transfer:ui.closeShortDescription',
    ),
    reverseLabel: t('inventory-transfer:ui.reverse'),
    reverseTitle: t('inventory-transfer:ui.reverseTitle'),
    reverseDescription: t(
      'inventory-transfer:ui.reverseDescription',
    ),
    cancelLabel: t('inventory-transfer:ui.cancel'),
    cancelTitle: t('inventory-transfer:ui.cancelTitle'),
    cancelDescription: t(
      'inventory-transfer:ui.cancelDescription',
    ),
    dialogConfirmLabel: t('common:actions.confirm', 'Confirm'),
    dialogCancelLabel: t('common:actions.cancel', 'Cancel'),
    retryLabel: t('common:actions.retry'),
    errorMessage: t('common:errors.generic'),
    noneLabel: t('common:labels.none'),
  };

  const receiveLines = transfer ? pendingReceiveLines(transfer) : null;

  return (
    <InventoryTransferDetailsView
      transfer={transfer}
      isLoading={isLoading}
      isError={isError || anyActionError}
      copy={copy}
      createdAt={transfer ? formatDate(transfer.createdAt) : ''}
      dispatchedAt={transfer?.dispatchedAt ? formatDate(transfer.dispatchedAt) : ''}
      canDispatch={
        (transfer ? canDispatchTransfer(transfer) : false) &&
        canDispatchPermission
      }
      canReceive={
        (transfer ? canReceiveTransfer(transfer) : false) &&
        canReceivePermission
      }
      canReturn={
        (transfer ? canSettleTransfer(transfer) : false) &&
        canReturnPermission
      }
      canCloseShort={
        (transfer ? canSettleTransfer(transfer) : false) &&
        canCloseShortPermission
      }
      canReverse={
        (transfer ? canReverseTransfer(transfer) : false) &&
        canReversePermission
      }
      canCancel={
        (transfer ? canCancelTransfer(transfer) : false) &&
        canCancelPermission
      }
      onBack={onBack}
      onRetry={() => refetch()}
      onDispatch={
        transfer && canDispatchPermission
          ? () => dispatchMutation.mutate(transferId)
          : undefined
      }
      onReceive={
        transfer && receiveLines && canReceivePermission
          ? () => receiveMutation.mutate({ transferId, input: { lines: receiveLines } })
          : undefined
      }
      onReturn={
        transfer && canReturnPermission
          ? () => returnMutation.mutate(transferId)
          : undefined
      }
      onCloseShort={
        transfer && canCloseShortPermission
          ? () => closeShortMutation.mutate(transferId)
          : undefined
      }
      onReverse={
        transfer && canReversePermission
          ? () => reverseMutation.mutate(transferId)
          : undefined
      }
      onCancel={
        transfer && canCancelPermission
          ? () => cancelMutation.mutate(transferId)
          : undefined
      }
      actionPending={actionPending}
      dialog={dialog}
      onDialogChange={setDialog}
    />
  );
}
