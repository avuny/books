import { useLocalSearchParams } from 'expo-router';
import { ReportsContainer } from '../../../../../features/accounting-module';

/** Financial reports: trial balance, P&L, balance sheet (server figures only). */
export default function ReportsScreen() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  return <ReportsContainer orgId={orgId} />;
}
