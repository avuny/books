import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesInvoiceDetails } from '../../../../features/sales-invoice-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-invoices/$invoiceId.tsx. */
export default function SalesInvoiceDetailsScreen() {
  const { orgId, invoiceId } = useLocalSearchParams<{
    orgId: string;
    invoiceId: string;
  }>();
  const router = useRouter();
  return (
    <SalesInvoiceDetails
      orgId={orgId}
      invoiceId={invoiceId}
      onBack={() => router.back()}
      onRecordPayment={(id) =>
        router.push(
          `/organization/${orgId}/customer-payments/record?invoiceId=${encodeURIComponent(id)}`,
        )
      }
    />
  );
}
