import { Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';
import type { PurchaseOrderStatus } from '../types';

export interface PurchaseOrderLineRow {
  id: string;
  title: string;
  subtitle: string;
  total: string;
}

export interface PurchaseOrderReceiptRow {
  id: string;
  number: string;
  date: string;
  value: string;
  status: string;
  statusLabel: string;
  billStatusLabel: string;
}

export interface PurchaseOrderDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  supplierLabel: string;
  orderDateLabel: string;
  expectedDeliveryLabel: string;
  paymentTermLabel: string;
  warehouseLabel: string;
  supplierReferenceLabel: string;
  notesLabel: string;
  closeReasonLabel: string;
  amountsTitle: string;
  subtotalLabel: string;
  discountLabel: string;
  taxLabel: string;
  totalLabel: string;
  linesTitle: string;
  receiptsTitle: string;
  receiptsEmpty: string;
}

export interface PurchaseOrderDetailsViewProps {
  copy: PurchaseOrderDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  order: {
    number: string;
    supplierName: string;
    orderDate: string;
    expectedDeliveryDate: string | null;
    paymentTermName: string | null;
    warehouseName: string | null;
    supplierReference: string | null;
    notes: string | null;
    closeReason: string | null;
    status: PurchaseOrderStatus;
    statusLabel: string;
    subtotal: string;
    discount: string;
    tax: string;
    total: string;
    lines: readonly PurchaseOrderLineRow[];
  } | null;
  receiptsLoading: boolean;
  receipts: readonly PurchaseOrderReceiptRow[];
  onOpenReceipt?: (receiptId: string) => void;
}

/**
 * Pure view: one purchase order — header, amounts, lines, and the
 * receipts raised against it. No hooks, no navigation.
 */
export function PurchaseOrderDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  order,
  receiptsLoading,
  receipts,
  onOpenReceipt,
}: PurchaseOrderDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={order ? order.number : copy.title}
          onBack={onBack}
          backLabel={copy.backLabel}
        />
      }
    >
      {loading ? (
        <View className="gap-2">
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : error ? (
        <ErrorState
          message={copy.errorMessage}
          retryLabel={copy.retryLabel}
          onRetry={onRetry}
        />
      ) : !order ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-base font-semibold text-foreground">
                  {order.supplierName}
                </Text>
                <StatusBadge status={order.status} label={order.statusLabel} />
              </View>
              <DetailLine label={copy.orderDateLabel} value={order.orderDate} />
              <DetailLine label={copy.expectedDeliveryLabel} value={order.expectedDeliveryDate} />
              <DetailLine label={copy.paymentTermLabel} value={order.paymentTermName} />
              <DetailLine label={copy.warehouseLabel} value={order.warehouseName} />
              <DetailLine label={copy.supplierReferenceLabel} value={order.supplierReference} />
              <DetailLine label={copy.notesLabel} value={order.notes} />
              <DetailLine label={copy.closeReasonLabel} value={order.closeReason} />
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.amountsTitle} />
            <View className="mt-2 gap-1.5">
              <AmountLine label={copy.subtotalLabel} value={order.subtotal} />
              <AmountLine label={copy.discountLabel} value={order.discount} />
              <AmountLine label={copy.taxLabel} value={order.tax} />
              <AmountLine label={copy.totalLabel} value={order.total} strong />
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.linesTitle} />
            <View className="mt-2">
              {order.lines.map((line) => (
                <ListRow
                  key={line.id}
                  title={line.title}
                  subtitle={line.subtitle}
                  value={line.total}
                />
              ))}
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.receiptsTitle} />
            <View className="mt-2">
              {receiptsLoading ? (
                <SkeletonCard />
              ) : receipts.length === 0 ? (
                <Text className="py-2 text-sm text-muted-foreground">
                  {copy.receiptsEmpty}
                </Text>
              ) : (
                receipts.map((receipt) => (
                  <ListRow
                    key={receipt.id}
                    title={receipt.number}
                    subtitle={`${receipt.date} · ${receipt.billStatusLabel}`}
                    value={receipt.value}
                    status={receipt.status}
                    statusLabel={receipt.statusLabel}
                    onPress={
                      onOpenReceipt ? () => onOpenReceipt(receipt.id) : undefined
                    }
                  />
                ))
              )}
            </View>
          </Card>
        </View>
      )}
    </Screen>
  );
}

function DetailLine({ label, value }: { label: string; value: string | null }) {
  if (value === null || value === '') return null;
  return (
    <View className="flex-row items-start justify-between gap-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-end text-sm text-foreground">{value}</Text>
    </View>
  );
}

function AmountLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text
        className={`text-sm tabular-nums text-foreground ${strong ? 'font-semibold' : ''}`}
      >
        {value}
      </Text>
    </View>
  );
}
