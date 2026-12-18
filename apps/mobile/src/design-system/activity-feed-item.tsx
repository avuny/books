import { Text, View } from 'react-native';

/**
 * Activity feed item (dashboard recent-activity row). Pure view: all
 * strings are already translated/formatted by the caller — `timestamp`
 * is a locale-formatted date, `amount` a locale-formatted money
 * string. `glyph` is an optional text glyph for the leading mark.
 */
export interface ActivityFeedItemProps {
  glyph?: string;
  /** Already-translated title, e.g. the document type label. */
  title: string;
  description?: string;
  /** Document reference, e.g. "INV-0042". */
  reference?: string;
  /** Already-formatted amount, e.g. "1,200.00". */
  amount?: string;
  /** Already-formatted timestamp, e.g. "1 Dec 2026". */
  timestamp?: string;
  /**
   * Show the trailing chevron. Only rows with a real detail route
   * get one — inert rows (customer payments, receipts, deliveries:
   * no destination exists) render without it, so they do not look
   * tappable. The caller passes `openable` for this.
   */
  showChevron?: boolean;
  testID?: string;
}

export function ActivityFeedItem({
  glyph,
  title,
  description,
  reference,
  amount,
  timestamp,
  showChevron,
  testID,
}: ActivityFeedItemProps) {
  return (
    <View
      testID={testID}
      className="flex-row items-start gap-3 border-b border-border py-3"
    >
      {glyph ? (
        <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">
          <Text aria-hidden className="text-lg text-muted-foreground">
            {glyph}
          </Text>
        </View>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-base font-medium text-foreground">
          {title}
        </Text>
        {description ? (
          <Text numberOfLines={2} className="text-sm text-muted-foreground">
            {description}
          </Text>
        ) : null}
        {reference ? (
          <Text numberOfLines={1} className="text-sm tabular-nums text-muted-foreground">
            {reference}
          </Text>
        ) : null}
      </View>
      <View className="shrink-0 items-end">
        {amount ? (
          <Text numberOfLines={1} className="text-base tabular-nums text-foreground">
            {amount}
          </Text>
        ) : null}
        {timestamp ? (
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            {timestamp}
          </Text>
        ) : null}
      </View>
      {showChevron ? (
        <Text aria-hidden className="shrink-0 text-xl text-muted-foreground rtl:rotate-180">
          ›
        </Text>
      ) : null}
    </View>
  );
}
