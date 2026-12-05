/**
 * Monthly grouped bar chart. Pure view: months, labels and formatted
 * values arrive already shaped (`lib/chart.ts`); no API, no `t()`,
 * no navigation. Dependency-free rendering — plain Views with
 * percentage heights inside a fixed-height row, no chart library.
 *
 * Bars are `flex-row` so React Native flips their order in RTL
 * automatically (chronological right-to-left in Arabic); month labels
 * come from `Intl` in the container's locale. Heights are ratios for
 * drawing only; every amount a person reads is the exact formatted
 * string from the server's minor-unit values.
 *
 * Tapping a month column selects it and updates the readout (the web
 * chart card's hover readout, as a tap — there is no hover on a phone).
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type {
  HomeChartLegendItem,
  HomeChartMonth,
} from '../dashboard-view';

export interface MonthlyBarChartProps {
  months: HomeChartMonth[];
  legend: HomeChartLegendItem[];
}

export function MonthlyBarChart({ months, legend }: MonthlyBarChartProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const selectedIndex =
    selected ?? (months.length > 0 ? months.length - 1 : 0);
  const selectedMonth = months[selectedIndex];

  return (
    <View className="gap-3">
      {/* Legend: one swatch + label per series. */}
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
        {legend.map((item) => (
          <View key={item.key} className="flex-row items-center gap-1.5">
            <View
              aria-hidden
              className={`h-2.5 w-2.5 rounded-full ${item.swatchClassName}`}
            />
            <Text className="text-xs text-muted-foreground">{item.label}</Text>
          </View>
        ))}
      </View>

      {/* Readout for the selected month: exact formatted values. */}
      {selectedMonth ? (
        <View className="rounded-xl bg-muted/40 px-3 py-2">
          <Text className="text-sm font-medium text-foreground">
            {selectedMonth.monthTitle}
          </Text>
          {selectedMonth.values.map((value) => (
            <Text
              key={value.key}
              className="mt-0.5 text-sm text-muted-foreground"
            >
              {value.label}{' '}
              <Text className="font-medium tabular-nums text-foreground">
                {value.formattedValue}
              </Text>
            </Text>
          ))}
        </View>
      ) : null}

      {/* Bars: one tappable column per month, bars grouped side by side. */}
      <View className="h-44 flex-row" role="group">
        {months.map((month, i) => (
          <Pressable
            key={month.month}
            onPress={() => setSelected(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === selectedIndex }}
            accessibilityLabel={`${month.monthTitle}: ${month.values
              .map((v) => `${v.label} ${v.formattedValue}`)
              .join(', ')}`}
            className={`h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 ${
              i === selectedIndex ? 'bg-muted/60' : ''
            }`}
          >
            <View className="flex h-40 w-full flex-row items-end justify-center gap-0.5">
              {month.values.map((value) => (
                <View
                  key={value.key}
                  aria-hidden
                  style={{ height: `${value.heightPct}%` }}
                  className={`w-full max-w-5 rounded-t-md ${
                    legend.find((l) => l.key === value.key)
                      ?.swatchClassName ?? 'bg-chart-1'
                  }`}
                />
              ))}
            </View>
            <Text
              numberOfLines={1}
              className="text-[10px] text-muted-foreground"
            >
              {month.monthLabel}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
