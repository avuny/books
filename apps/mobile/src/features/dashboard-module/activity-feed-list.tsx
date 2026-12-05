/**
 * Activity feed list. Pure view: sections arrive already grouped
 * (Today / Yesterday / Earlier) and already translated/formatted by
 * the container; each row already knows whether it is openable
 * (`HomeActivityRow.openable` — only rows whose entity has a real
 * detail route are pressable, so a tap can never dead-end).
 *
 * Pagination-ready: `hasMore` / `isLoadingMore` / `onLoadMore` /
 * `loadMoreLabel` follow `ActivityFeedPage` in `./lib/activity-feed`.
 * The Load More control renders only when all four are present; with
 * the widget source `hasMore` is false and nothing renders — no
 * phantom loading, no dead button.
 */
import { Pressable, Text, View } from 'react-native';
import { ActivityFeedItem, Button } from '../../design-system';
import type { HomeActivitySection } from './dashboard-view';
import type { RecentActivityRow } from './dashboard-api';

export interface ActivityFeedListProps {
  sections: HomeActivitySection[];
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreLabel?: string;
  onLoadMore?: () => void;
  onOpenActivity: (row: RecentActivityRow) => void;
}

export function ActivityFeedList({
  sections,
  hasMore,
  isLoadingMore,
  loadMoreLabel,
  onLoadMore,
  onOpenActivity,
}: ActivityFeedListProps) {
  return (
    <View className="gap-3">
      {sections.map((section) => (
        <View key={section.key} className="gap-1">
          <Text className="text-sm font-semibold text-muted-foreground">
            {section.title}
          </Text>
          {section.rows.map((activityRow) =>
            activityRow.openable ? (
              <Pressable
                key={activityRow.row.id}
                onPress={() => onOpenActivity(activityRow.row)}
                accessibilityRole="button"
                accessibilityLabel={`${activityRow.title} ${activityRow.reference}`}
              >
                <ActivityFeedItem
                  title={activityRow.title}
                  description={activityRow.description}
                  reference={activityRow.reference}
                  amount={activityRow.amount}
                  timestamp={activityRow.timestamp}
                  showChevron
                />
              </Pressable>
            ) : (
              <ActivityFeedItem
                key={activityRow.row.id}
                title={activityRow.title}
                description={activityRow.description}
                reference={activityRow.reference}
                amount={activityRow.amount}
                timestamp={activityRow.timestamp}
              />
            ),
          )}
        </View>
      ))}
      {hasMore && onLoadMore && loadMoreLabel ? (
        <Button
          label={loadMoreLabel}
          variant="secondary"
          loading={isLoadingMore}
          onPress={onLoadMore}
          testID="activity-feed-load-more"
        />
      ) : null}
    </View>
  );
}
