import { useLocalSearchParams, useRouter } from 'expo-router';
import { SalesInvoiceList } from '../../../../features/sales-invoice-module';

/** Mirrors apps/web/src/routes/organization/$orgId/sales-invoices/index.tsx. */
export default function SalesInvoicesScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const router = useRouter();
  return (
    <SalesInvoiceList
      orgId={orgId}
      onSelectInvoice={(invoice) =>
        router.push(`/organization/${orgId}/sales-invoices/${invoice.id}`)
      }
    />
  );
}
