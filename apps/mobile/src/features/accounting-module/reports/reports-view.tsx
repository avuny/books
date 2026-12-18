/**
 * Pure financial reports view. Receives already-translated `copy` and
 * already-formatted sections from its container. Every figure comes
 * from the server response — the phone formats amounts only, it never
 * sums, nets, or derives a figure.
 */
import { FlatList, Text, View } from 'react-native';
import {
  Button,
  Card,
  FilterChips,
  ListRow,
  SectionHeader,
  StatusBadge,
  TextInput,
  type FilterChipOption,
} from '../../../design-system';

export type ReportId = 'trial-balance' | 'profit-and-loss' | 'balance-sheet';

export interface ReportSectionView {
  title: string;
  rows: { label: string; amount: string }[];
  totalLabel?: string;
  totalAmount?: string;
}

export interface ReportsCopy {
  title: string;
  description: string;
  trialBalanceLabel: string;
  profitAndLossLabel: string;
  balanceSheetLabel: string;
  asOfLabel: string;
  fromLabel: string;
  toLabel: string;
  applyLabel: string;
  balancedLabel: string;
  notBalancedLabel: string;
  dateHint: string;
}

export interface ReportsViewProps {
  copy: ReportsCopy;
  reportOptions: FilterChipOption[];
  selectedReport: ReportId;
  onSelectReport: (report: ReportId) => void;
  from: string;
  to: string;
  asOf: string;
  onFromChange: (text: string) => void;
  onToChange: (text: string) => void;
  onAsOfChange: (text: string) => void;
  onApplyRange: () => void;
  sections: ReportSectionView[];
  balanced: boolean | null;
}

export function ReportsView({
  copy,
  reportOptions,
  selectedReport,
  onSelectReport,
  from,
  to,
  asOf,
  onFromChange,
  onToChange,
  onAsOfChange,
  onApplyRange,
  sections,
  balanced,
}: ReportsViewProps) {
  // One FlatList owns the scrolling (the header is ListHeaderComponent)
  // so there is no nested scroll view when the container's Screen
  // scrolls — the sections list is the screen's scrollable content.
  return (
    <FlatList
      data={sections}
      keyExtractor={(section) => section.title}
      ListHeaderComponent={
        <View className="gap-3 pb-3">
          <SectionHeader title={copy.title} subtitle={copy.description} />
          <FilterChips
            options={reportOptions}
            selectedValue={selectedReport}
            onSelect={(value) =>
              onSelectReport((value as ReportId) ?? 'trial-balance')
            }
            testID="report-selector"
          />
          {selectedReport === 'profit-and-loss' ? (
            <View className="gap-3">
              <TextInput
                label={copy.fromLabel}
                value={from}
                onChangeText={onFromChange}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                autoCorrect={false}
                testID="report-from"
              />
              <TextInput
                label={copy.toLabel}
                value={to}
                onChangeText={onToChange}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                autoCorrect={false}
                testID="report-to"
              />
              <Button label={copy.applyLabel} onPress={onApplyRange} />
            </View>
          ) : (
            <View className="gap-3">
              <TextInput
                label={copy.asOfLabel}
                value={asOf}
                onChangeText={onAsOfChange}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                autoCorrect={false}
                testID="report-as-of"
              />
              <Button label={copy.applyLabel} onPress={onApplyRange} />
            </View>
          )}
          <Text className="text-xs text-muted-foreground">{copy.dateHint}</Text>
          {balanced !== null ? (
            <StatusBadge
              status={balanced ? 'balanced' : 'not-balanced'}
              label={balanced ? copy.balancedLabel : copy.notBalancedLabel}
              tone={balanced ? 'success' : 'destructive'}
            />
          ) : null}
        </View>
      }
      renderItem={({ item: section }) => (
          <View className="gap-2 pb-4">
            <SectionHeader title={section.title} />
            {section.rows.map((row) => (
              <ListRow
                key={row.label}
                title={row.label}
                value={row.amount}
                testID={`report-row-${row.label}`}
              />
            ))}
            {section.totalLabel && section.totalAmount ? (
              <Card>
                <View className="flex-row items-center justify-between">
                  <Text className="text-base font-semibold text-foreground">
                    {section.totalLabel}
                  </Text>
                  <Text className="text-base font-semibold text-foreground">
                    {section.totalAmount}
                  </Text>
                </View>
              </Card>
            ) : null}
          </View>
        )}
    />
  );
}
