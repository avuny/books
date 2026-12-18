/**
 * One dashboard chart section. Pure view: the section (title, status,
 * shaped months) and already-translated copy arrive as props; taps
 * call `onRetry` and the container decides what to refetch.
 * Loading / error / empty / ready mirror the other Home sections in
 * `dashboard-view.tsx`.
 */
import { Text, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  SkeletonCard,
} from '../../../design-system';
import type { HomeChartSection } from '../dashboard-view';
import { MonthlyBarChart } from './monthly-bar-chart';

export interface ChartSectionCopy {
  /** Empty chart title (`dashboard:ui.none`). */
  emptyTitle: string;
  /** Per-widget load failure (`dashboard:ui.error`). */
  errorText: string;
  /** Retry label (`dashboard:ui.retry`). */
  retryLabel: string;
  /** Truncated-series note (`dashboard:ui.truncated`). */
  truncatedNote: string;
}

export interface ChartSectionProps {
  section: HomeChartSection;
  copy: ChartSectionCopy;
  onRetry: (sectionId: string) => void;
}

export function ChartSection({ section, copy, onRetry }: ChartSectionProps) {
  return (
    <View className="gap-3">
      <SectionHeader title={section.title} />
      {section.status === 'loading' ? (
        <SkeletonCard />
      ) : section.status === 'error' ? (
        <Card>
          <Text className="text-sm text-destructive">{copy.errorText}</Text>
          <View className="mt-3">
            <Button
              label={copy.retryLabel}
              variant="secondary"
              size="sm"
              onPress={() => onRetry(section.id)}
            />
          </View>
        </Card>
      ) : section.isEmpty ? (
        <EmptyState title={copy.emptyTitle} />
      ) : (
        <Card>
          <MonthlyBarChart months={section.months} legend={section.legend} />
          {section.truncated ? (
            <Text className="mt-3 text-xs text-muted-foreground">
              {copy.truncatedNote}
            </Text>
          ) : null}
        </Card>
      )}
    </View>
  );
}
