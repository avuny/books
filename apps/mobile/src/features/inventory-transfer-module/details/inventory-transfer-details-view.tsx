import { Text, View } from 'react-native';
import { Button, Card, Dialog, ErrorState, LoadingSkeleton, Screen, SectionHeader, StatusBadge } from '../../../design-system';
// Exact decimal sums live in the warehouse module's pure lib (no shared
// pure-helpers package exists for mobile features).
import { sumDecimalStrings } from '../../warehouse-module/lib/stock-snapshot';
import type { InventoryTransferDto } from '../types';

/** Pure view: transfer details. Receives already-translated copy from its container. */
export type InventoryTransferDetailsViewCopy = {
  backLabel: string;
  statusLabel: string;
  referenceLabel: string;
  dateLabel: string;
  sourceLabel: string;
  destinationLabel: string;
  descriptionLabel: string;
  createdLabel: string;
  dispatchedLabel: string;
  linesTitle: string;
  linesEmpty: string;
  requestedLabel: string;
  dispatchedQtyLabel: string;
  receivedLabel: string;
  pendingLabel: string;
  eventsTitle: string;
  eventsEmpty: string;
  getEventKindLabel: (kind: string) => string;
  dispatchLabel: string;
  dispatchTitle: string;
  dispatchDescription: string;
  receiveLabel: string;
  receiveTitle: string;
  receiveDescription: string;
  returnLabel: string;
  returnTitle: string;
  returnDescription: string;
  closeShortLabel: string;
  closeShortTitle: string;
  closeShortDescription: string;
  reverseLabel: string;
  reverseTitle: string;
  reverseDescription: string;
  cancelLabel: string;
  cancelTitle: string;
  cancelDescription: string;
  dialogConfirmLabel: string;
  dialogCancelLabel: string;
  retryLabel: string;
  errorMessage: string;
  noneLabel: string;
};

export type InventoryTransferDetailsViewProps = {
  transfer: InventoryTransferDto | null;
  isLoading: boolean;
  isError: boolean;
  copy: InventoryTransferDetailsViewCopy;
  createdAt: string;
  dispatchedAt: string;
  canDispatch: boolean;
  canReceive: boolean;
  canReturn: boolean;
  canCloseShort: boolean;
  canReverse: boolean;
  canCancel: boolean;
  onBack?: () => void;
  onRetry?: () => void;
  onDispatch?: () => void;
  onReceive?: () => void;
  onReturn?: () => void;
  onCloseShort?: () => void;
  onReverse?: () => void;
  onCancel?: () => void;
  actionPending: boolean;
  dialog: 'dispatch' | 'receive' | 'return' | 'close-short' | 'reverse' | 'cancel' | null;
  onDialogChange: (dialog: InventoryTransferDetailsViewProps['dialog']) => void;
};

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-border py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="shrink text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

export function InventoryTransferDetailsView({
  transfer,
  isLoading,
  isError,
  copy,
  createdAt,
  dispatchedAt,
  canDispatch,
  canReceive,
  canReturn,
  canCloseShort,
  canReverse,
  canCancel,
  onBack,
  onRetry,
  onDispatch,
  onReceive,
  onReturn,
  onCloseShort,
  onReverse,
  onCancel,
  actionPending,
  dialog,
  onDialogChange,
}: InventoryTransferDetailsViewProps) {
  const dialogCopy =
    dialog === 'dispatch'
      ? { title: copy.dispatchTitle, description: copy.dispatchDescription, confirm: onDispatch }
      : dialog === 'receive'
        ? { title: copy.receiveTitle, description: copy.receiveDescription, confirm: onReceive }
        : dialog === 'return'
          ? { title: copy.returnTitle, description: copy.returnDescription, confirm: onReturn }
          : dialog === 'close-short'
            ? { title: copy.closeShortTitle, description: copy.closeShortDescription, confirm: onCloseShort }
            : dialog === 'reverse'
              ? { title: copy.reverseTitle, description: copy.reverseDescription, confirm: onReverse }
              : dialog === 'cancel'
                ? { title: copy.cancelTitle, description: copy.cancelDescription, confirm: onCancel }
                : null;

  return (
    <Screen testID="inventory-transfer-details">
      <View className="gap-4 px-4 pb-4">
        {isLoading ? (
          <View className="gap-2" aria-busy>
            <LoadingSkeleton className="h-7 w-1/2" />
            <LoadingSkeleton className="h-40 w-full" />
          </View>
        ) : isError || !transfer ? (
          <ErrorState
            message={copy.errorMessage}
            retryLabel={copy.retryLabel}
            onRetry={onRetry ?? (() => {})}
          />
        ) : (
          <>
            {onBack ? (
              <Text
                onPress={onBack}
                accessibilityRole="button"
                className="text-sm text-primary"
              >
                {copy.backLabel}
              </Text>
            ) : null}
            <View className="gap-1">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="text-xl font-semibold text-foreground">{transfer.number}</Text>
                <StatusBadge status={transfer.status} label={copy.statusLabel} />
              </View>
              {transfer.description ? (
                <Text className="text-sm text-muted-foreground">{transfer.description}</Text>
              ) : null}
            </View>

            <Card>
              <FactRow
                label={copy.referenceLabel}
                value={transfer.referenceNumber ?? copy.noneLabel}
              />
              <FactRow label={copy.dateLabel} value={transfer.date} />
              <FactRow
                label={copy.sourceLabel}
                value={transfer.sourceWarehouseName ?? copy.noneLabel}
              />
              <FactRow
                label={copy.destinationLabel}
                value={transfer.destinationWarehouseName ?? copy.noneLabel}
              />
              <FactRow label={copy.createdLabel} value={createdAt} />
              {transfer.dispatchedAt ? (
                <FactRow label={copy.dispatchedLabel} value={dispatchedAt} />
              ) : null}
            </Card>

            <View className="gap-2">
              {canDispatch ? (
                <Button
                  label={copy.dispatchLabel}
                  onPress={() => onDialogChange('dispatch')}
                  loading={actionPending}
                  disabled={actionPending}
                />
              ) : null}
              {canReceive ? (
                <Button
                  label={copy.receiveLabel}
                  onPress={() => onDialogChange('receive')}
                  loading={actionPending}
                  disabled={actionPending}
                />
              ) : null}
              {canReturn || canCloseShort ? (
                <View className="flex-row gap-2">
                  {canReturn ? (
                    <View className="flex-1">
                      <Button
                        label={copy.returnLabel}
                        variant="secondary"
                        onPress={() => onDialogChange('return')}
                        loading={actionPending}
                        disabled={actionPending}
                      />
                    </View>
                  ) : null}
                  {canCloseShort ? (
                    <View className="flex-1">
                      <Button
                        label={copy.closeShortLabel}
                        variant="secondary"
                        onPress={() => onDialogChange('close-short')}
                        loading={actionPending}
                        disabled={actionPending}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
              {canReverse ? (
                <Button
                  label={copy.reverseLabel}
                  variant="secondary"
                  onPress={() => onDialogChange('reverse')}
                  loading={actionPending}
                  disabled={actionPending}
                />
              ) : null}
              {canCancel ? (
                <Button
                  label={copy.cancelLabel}
                  variant="danger"
                  onPress={() => onDialogChange('cancel')}
                  loading={actionPending}
                  disabled={actionPending}
                />
              ) : null}
            </View>

            <SectionHeader title={copy.linesTitle} />
            {transfer.lines.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{copy.linesEmpty}</Text>
            ) : (
              transfer.lines.map((line) => {
                const pending = sumDecimalStrings(
                  line.allocations.map((a) => a.pendingBaseQty),
                );
                const received = sumDecimalStrings(
                  line.allocations.map((a) => a.receivedBaseQty),
                );
                return (
                  <Card key={line.id}>
                    <Text className="text-base font-medium text-foreground">
                      {line.itemName ?? line.itemId}
                    </Text>
                    <FactRow
                      label={copy.sourceLabel}
                      value={line.sourceLocationCode ?? line.sourceLocationId}
                    />
                    <FactRow
                      label={copy.destinationLabel}
                      value={line.destinationLocationCode ?? line.destinationLocationId}
                    />
                    <FactRow
                      label={copy.requestedLabel}
                      value={`${line.requestedBaseQty} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    <FactRow
                      label={copy.dispatchedQtyLabel}
                      value={`${line.dispatchedBaseQty} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    <FactRow
                      label={copy.receivedLabel}
                      value={`${received} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    <FactRow
                      label={copy.pendingLabel}
                      value={`${pending} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    {line.notes ? (
                      <FactRow label={copy.descriptionLabel} value={line.notes} />
                    ) : null}
                  </Card>
                );
              })
            )}

            <SectionHeader title={copy.eventsTitle} />
            {transfer.events.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{copy.eventsEmpty}</Text>
            ) : (
              transfer.events.map((event) => (
                <Card key={event.id}>
                  <Text className="text-base font-medium text-foreground">
                    {copy.getEventKindLabel(event.kind)} · #{event.eventNo}
                  </Text>
                  {event.note ? (
                    <Text className="text-sm text-muted-foreground">{event.note}</Text>
                  ) : null}
                </Card>
              ))
            )}

            {dialogCopy ? (
              <Dialog
                visible={dialog !== null}
                title={dialogCopy.title}
                description={dialogCopy.description}
                confirmLabel={copy.dialogConfirmLabel}
                cancelLabel={copy.dialogCancelLabel}
                onConfirm={() => {
                  onDialogChange(null);
                  dialogCopy.confirm?.();
                }}
                onCancel={() => onDialogChange(null)}
                loading={actionPending}
                destructive={dialog === 'cancel' || dialog === 'close-short'}
              />
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
