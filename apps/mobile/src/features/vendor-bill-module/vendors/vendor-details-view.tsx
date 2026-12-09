import { Text, View } from 'react-native';
import {
  AppHeader,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusBadge,
} from '../../../design-system';

export interface VendorBillSummaryRow {
  id: string;
  number: string;
  invoiceDate: string;
  total: string;
  outstanding: string;
  status: string;
  statusLabel: string;
}

export interface VendorDetailsCopy {
  title: string;
  notFound: string;
  backLabel: string;
  errorMessage: string;
  retryLabel: string;
  contactTitle: string;
  emailLabel: string;
  phoneLabel: string;
  addressLabel: string;
  taxNumberLabel: string;
  websiteLabel: string;
  notesLabel: string;
  billsTitle: string;
  billsEmpty: string;
  totalOutstandingLabel: string;
  recordPaymentLabel: string;
}

export interface VendorDetailsViewProps {
  copy: VendorDetailsCopy;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onBack: () => void;
  vendor: {
    displayName: string;
    legalName: string | null;
    taxNumber: string | null;
    website: string | null;
    notes: string | null;
    emails: readonly { id: string; email: string; label: string | null; isPrimary: boolean }[];
    phones: readonly { id: string; phone: string; label: string | null; isPrimary: boolean }[];
    addresses: readonly { id: string; label: string | null; lines: string }[];
  } | null;
  billsLoading: boolean;
  bills: readonly VendorBillSummaryRow[];
  totalOutstanding: string | null;
  onOpenBill?: (billId: string) => void;
  onRecordPayment?: () => void;
  /**
   * True only when the vendor has at least one POSTED bill with an
   * outstanding balance — the record-payment flow only allocates
   * against those, so the button never opens a flow that cannot
   * accept this vendor.
   */
  canRecordPayment: boolean;
}

/**
 * Pure view: one vendor — contacts and their bills with the outstanding
 * total. No hooks, no navigation.
 */
export function VendorDetailsView({
  copy,
  loading,
  error,
  onRetry,
  onBack,
  vendor,
  billsLoading,
  bills,
  totalOutstanding,
  onOpenBill,
  onRecordPayment,
  canRecordPayment,
}: VendorDetailsViewProps) {
  return (
    <Screen
      header={
        <AppHeader
          title={vendor ? vendor.displayName : copy.title}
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
      ) : !vendor ? (
        <EmptyState title={copy.notFound} />
      ) : (
        <View className="gap-4">
          <Card>
            <View className="gap-2">
              {vendor.legalName ? (
                <Text className="text-base font-semibold text-foreground">
                  {vendor.legalName}
                </Text>
              ) : null}
              <DetailLine label={copy.taxNumberLabel} value={vendor.taxNumber} />
              <DetailLine label={copy.websiteLabel} value={vendor.website} />
              <DetailLine label={copy.notesLabel} value={vendor.notes} />
            </View>
          </Card>

          <Card>
            <SectionHeader title={copy.contactTitle} />
            <View className="mt-2 gap-1.5">
              {vendor.emails.map((email) => (
                <DetailLine
                  key={email.id}
                  label={email.label ?? copy.emailLabel}
                  value={email.email}
                />
              ))}
              {vendor.phones.map((phone) => (
                <DetailLine
                  key={phone.id}
                  label={phone.label ?? copy.phoneLabel}
                  value={phone.phone}
                />
              ))}
              {vendor.addresses.map((address) => (
                <DetailLine
                  key={address.id}
                  label={address.label ?? copy.addressLabel}
                  value={address.lines}
                />
              ))}
            </View>
          </Card>

          <Card>
            <SectionHeader
              title={copy.billsTitle}
              subtitle={
                totalOutstanding
                  ? `${copy.totalOutstandingLabel}: ${totalOutstanding}`
                  : undefined
              }
            />
            <View className="mt-2">
              {billsLoading ? (
                <SkeletonCard />
              ) : bills.length === 0 ? (
                <Text className="py-2 text-sm text-muted-foreground">
                  {copy.billsEmpty}
                </Text>
              ) : (
                bills.map((bill) => (
                  <ListRow
                    key={bill.id}
                    title={bill.number}
                    subtitle={bill.invoiceDate}
                    value={bill.total}
                    status={bill.status}
                    statusLabel={bill.statusLabel}
                    onPress={
                      onOpenBill ? () => onOpenBill(bill.id) : undefined
                    }
                  />
                ))
              )}
            </View>
          </Card>

          {canRecordPayment && onRecordPayment ? (
            <Button
              label={copy.recordPaymentLabel}
              variant="secondary"
              onPress={onRecordPayment}
              testID="vendor-record-payment"
            />
          ) : null}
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
