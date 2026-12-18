import { Text, View } from 'react-native';
import { Button, Card, Dialog, ErrorState, LoadingSkeleton, Screen, SectionHeader, StatusBadge } from '../../../design-system';
import type { InventoryAdjustmentDto } from '../types';

/** Pure view: adjustment details. Receives already-translated copy from its container. */
export type InventoryAdjustmentDetailsViewCopy = {
  backLabel: string;
  statusLabel: string;
  referenceLabel: string;
  dateLabel: string;
  warehouseLabel: string;
  reasonLabel: string;
  descriptionLabel: string;
  createdByLabel: string;
  createdAtLabel: string;
  confirmedByLabel: string;
  confirmedAtLabel: string;
  stockMovementLabel: string;
  journalEntryLabel: string;
  linesTitle: string;
  linesEmpty: string;
  locationLabel: string;
  systemQuantityLabel: string;
  countedQuantityLabel: string;
  differenceLabel: string;
  unitCostLabel: string;
  notesLabel: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmTitle: string;
  confirmDescription: string;
  cancelTitle: string;
  cancelDescription: string;
  dialogConfirmLabel: string;
  dialogCancelLabel: string;
  pendingPostingLabel: string;
  retryLabel: string;
  errorMessage: string;
  noneLabel: string;
};

export type InventoryAdjustmentDetailsViewProps = {
  adjustment: InventoryAdjustmentDto | null;
  isLoading: boolean;
  isError: boolean;
  copy: InventoryAdjustmentDetailsViewCopy;
  createdAt: string;
  confirmedAt: string;
  onBack?: () => void;
  onRetry?: () => void;
  onConfirm?: () => void;
  onCancel?: () => void;
  isConfirming: boolean;
  isCancelling: boolean;
  confirmOpen: boolean;
  onConfirmOpenChange: (open: boolean) => void;
  cancelOpen: boolean;
  onCancelOpenChange: (open: boolean) => void;
};

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-border py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="shrink text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

export function InventoryAdjustmentDetailsView({
  adjustment,
  isLoading,
  isError,
  copy,
  createdAt,
  confirmedAt,
  onBack,
  onRetry,
  onConfirm,
  onCancel,
  isConfirming,
  isCancelling,
  confirmOpen,
  onConfirmOpenChange,
  cancelOpen,
  onCancelOpenChange,
}: InventoryAdjustmentDetailsViewProps) {
  const isDraft = adjustment?.status === 'DRAFT';

  return (
    <Screen testID="inventory-adjustment-details">
      <View className="gap-4 px-4 pb-4">
        {isLoading ? (
          <View className="gap-2" aria-busy>
            <LoadingSkeleton className="h-7 w-1/2" />
            <LoadingSkeleton className="h-40 w-full" />
          </View>
        ) : isError || !adjustment ? (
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
                <Text className="text-xl font-semibold text-foreground">{adjustment.number}</Text>
                <StatusBadge status={adjustment.status} label={copy.statusLabel} />
              </View>
              {adjustment.description ? (
                <Text className="text-sm text-muted-foreground">{adjustment.description}</Text>
              ) : null}
            </View>

            <Card>
              <FactRow
                label={copy.referenceLabel}
                value={adjustment.referenceNumber ?? copy.noneLabel}
              />
              <FactRow label={copy.dateLabel} value={adjustment.date} />
              <FactRow
                label={copy.warehouseLabel}
                value={adjustment.warehouseName ?? copy.noneLabel}
              />
              <FactRow
                label={copy.reasonLabel}
                value={adjustment.reasonName ?? copy.noneLabel}
              />
              <FactRow
                label={copy.createdByLabel}
                value={adjustment.createdByName ?? copy.noneLabel}
              />
              <FactRow label={copy.createdAtLabel} value={createdAt} />
              {adjustment.status === 'CONFIRMED' ? (
                <>
                  <FactRow
                    label={copy.confirmedByLabel}
                    value={adjustment.confirmedByName ?? copy.noneLabel}
                  />
                  <FactRow label={copy.confirmedAtLabel} value={confirmedAt} />
                  <FactRow
                    label={copy.stockMovementLabel}
                    value={adjustment.stockMovementId ?? copy.noneLabel}
                  />
                  <FactRow
                    label={copy.journalEntryLabel}
                    value={adjustment.journalEntryNumber ?? copy.noneLabel}
                  />
                </>
              ) : null}
              {isDraft ? (
                <Text className="py-2 text-sm text-muted-foreground">
                  {copy.pendingPostingLabel}
                </Text>
              ) : null}
            </Card>

            {isDraft && onConfirm && onCancel ? (
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Button
                    label={copy.confirmLabel}
                    onPress={() => onConfirmOpenChange(true)}
                    loading={isConfirming}
                    disabled={isConfirming || isCancelling}
                  />
                </View>
                <View className="flex-1">
                  <Button
                    label={copy.cancelLabel}
                    variant="secondary"
                    onPress={() => onCancelOpenChange(true)}
                    loading={isCancelling}
                    disabled={isConfirming || isCancelling}
                  />
                </View>
              </View>
            ) : null}

            <SectionHeader title={copy.linesTitle} />
            {adjustment.lines.length === 0 ? (
              <Text className="text-sm text-muted-foreground">{copy.linesEmpty}</Text>
            ) : (
              adjustment.lines.map((line) => {
                const delta = line.quantityDeltaBase;
                const deltaLabel = delta.startsWith('-') ? delta : `+${delta}`;
                return (
                  <Card key={line.id}>
                    <Text className="text-base font-medium text-foreground">
                      {line.itemName ?? line.itemId}
                    </Text>
                    <FactRow
                      label={copy.locationLabel}
                      value={line.locationName ?? line.locationId}
                    />
                    <FactRow
                      label={copy.systemQuantityLabel}
                      value={`${line.systemQuantityBase} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    <FactRow
                      label={copy.countedQuantityLabel}
                      value={`${line.countedQuantityBase} ${line.baseUnitSymbol ?? ''}`.trim()}
                    />
                    <FactRow label={copy.differenceLabel} value={deltaLabel} />
                    {line.unitCost ? (
                      <FactRow label={copy.unitCostLabel} value={line.unitCost} />
                    ) : null}
                    {line.notes ? (
                      <FactRow label={copy.notesLabel} value={line.notes} />
                    ) : null}
                  </Card>
                );
              })
            )}

            <Dialog
              visible={confirmOpen}
              title={copy.confirmTitle}
              description={copy.confirmDescription}
              confirmLabel={copy.dialogConfirmLabel}
              cancelLabel={copy.dialogCancelLabel}
              onConfirm={() => {
                onConfirmOpenChange(false);
                onConfirm?.();
              }}
              onCancel={() => onConfirmOpenChange(false)}
              loading={isConfirming}
            />
            <Dialog
              visible={cancelOpen}
              title={copy.cancelTitle}
              description={copy.cancelDescription}
              confirmLabel={copy.dialogConfirmLabel}
              cancelLabel={copy.dialogCancelLabel}
              onConfirm={() => {
                onCancelOpenChange(false);
                onCancel?.();
              }}
              onCancel={() => onCancelOpenChange(false)}
              loading={isCancelling}
              destructive
            />
          </>
        )}
      </View>
    </Screen>
  );
}
