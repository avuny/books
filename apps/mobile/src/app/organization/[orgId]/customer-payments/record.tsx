import { useLocalSearchParams, useRouter } from 'expo-router';
import { RecordPaymentForm } from '../../../../features/customer-payment-module';

/**
 * Mirrors apps/web/src/routes/organization/$orgId/customer-payments/record.tsx.
 * Prefill params (from an invoice or customer detail "Record payment"):
 * partyId, invoiceId.
 */
export default function RecordCustomerPaymentScreen() {
  const { orgId, partyId, invoiceId } = useLocalSearchParams<{
    orgId: string;
    partyId?: string;
    invoiceId?: string;
  }>();
  const router = useRouter();
  return (
    <RecordPaymentForm
      orgId={orgId}
      initialPartyId={partyId}
      initialInvoiceId={invoiceId}
      onSuccess={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
