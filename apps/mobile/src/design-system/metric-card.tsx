import { Text, View } from 'react-native';
import { trendDirection, trendGlyph } from './lib/trend';
import { Card } from './card';

/**
 * Metric card (dashboard KPI). Pure view: `value`, `deltaLabel` and
 * `previousLabel` are already formatted/translated by the caller
 * (numbers are locale-formatted in the container, never here).
 * `delta` is a percent change; its direction glyph comes from
 * lib/trend. `deltaTone` says whether the movement is good — rising
 * sales are good, rising expenses are not, so the caller decides.
 */
export type MetricDeltaTone = 'positive' | 'negative' | 'neutral';

const deltaToneClassNames: Record<MetricDeltaTone, string> = {
  positive: 'text-success',
  negative: 'text-destructive',
  neutral: 'text-muted-foreground',
};

export interface MetricCardProps {
  /** Already-translated label, e.g. "Sales". */
  label: string;
  /** Already locale-formatted value, e.g. "12,400.00". */
  value: string;
  /** Percent change vs the previous period (12.5 = +12.5%). */
  delta?: number | null;
  /** Already-formatted delta text, e.g. "+12.5%". Shown when `delta` is set. */
  deltaLabel?: string;
  deltaTone?: MetricDeltaTone;
  /** Already-translated previous-period note, e.g. "vs last month". */
  previousLabel?: string;
}

export function MetricCard({
  label,
  value,
  delta,
  deltaLabel,
  deltaTone = 'neutral',
  previousLabel,
}: MetricCardProps) {
  const direction = trendDirection(delta);
  const showDelta = delta !== null && delta !== undefined && deltaLabel !== undefined;
  return (
    <Card>
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </Text>
      {showDelta || previousLabel ? (
        <View className="mt-1 flex-row flex-wrap items-center gap-1">
          {showDelta ? (
            <Text className={`text-sm font-medium tabular-nums ${deltaToneClassNames[deltaTone]}`}>
              {trendGlyph[direction]} {deltaLabel}
            </Text>
          ) : null}
          {previousLabel ? (
            <Text className="text-sm text-muted-foreground">{previousLabel}</Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
