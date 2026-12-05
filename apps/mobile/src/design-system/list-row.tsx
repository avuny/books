import { Pressable, Text, View } from 'react-native';
import { StatusBadge } from './status-badge';

/**
 * List row. Pure view: all strings are already translated by the
 * caller. Pressable (with chevron) when `onPress` is given, plain
 * View otherwise. The chevron flips in RTL via rtl:rotate-180.
 */
export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Already-formatted trailing value, e.g. an amount. */
  value?: string;
  /** Raw domain status for the badge tone. */
  status?: string;
  /** Already-translated badge label. Shown only with `status`. */
  statusLabel?: string;
  onPress?: () => void;
  showChevron?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export function ListRow({
  title,
  subtitle,
  value,
  status,
  statusLabel,
  onPress,
  showChevron,
  accessibilityLabel,
  testID,
}: ListRowProps) {
  const chevron = showChevron ?? Boolean(onPress);
  const content = (
    <View className="flex-row items-center gap-3">
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-base font-medium text-foreground">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {status && statusLabel ? <StatusBadge status={status} label={statusLabel} /> : null}
      {value ? (
        <Text numberOfLines={1} className="shrink-0 text-base tabular-nums text-foreground">
          {value}
        </Text>
      ) : null}
      {chevron ? (
        <Text aria-hidden className="shrink-0 text-xl text-muted-foreground rtl:rotate-180">
          ›
        </Text>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} className="min-h-11 justify-center border-b border-border py-3">
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      testID={testID}
      className="min-h-11 justify-center border-b border-border py-3 active:bg-muted"
    >
      {content}
    </Pressable>
  );
}
