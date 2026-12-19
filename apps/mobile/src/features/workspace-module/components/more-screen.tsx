import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type {
  MobileShellCopy,
  MobileShellDestination,
  MobileShellMoreSection,
} from '../types';

/**
 * Pure More screen (#623 slice 1): the selected mode's non-primary
 * destinations, section-grouped, then the globals (outside modes),
 * then a sync-status slot the container fills. Locked destinations
 * are disabled signposts; they never fire the callback.
 */
export interface MoreScreenProps {
  copy: MobileShellCopy;
  sections: MobileShellMoreSection[];
  globals: MobileShellDestination[];
  syncStatus?: ReactNode;
  /** Present only over cached presentation (#623 slice 2). */
  staleLabel?: string;
  onSelectDestination: (destination: MobileShellDestination) => void;
}

function MoreDestination({
  copy,
  destination,
  onSelectDestination,
}: {
  copy: Pick<MobileShellCopy, 'lockedLabel'>;
  destination: MobileShellDestination;
  onSelectDestination: (destination: MobileShellDestination) => void;
}) {
  const locked = !!destination.locked;
  return (
    <Pressable
      testID={`more-${destination.id}`}
      accessibilityRole="button"
      accessibilityLabel={
        locked ? `${destination.label}, ${copy.lockedLabel}` : destination.label
      }
      accessibilityState={{ disabled: locked }}
      disabled={locked}
      onPress={() => onSelectDestination(destination)}
      className="px-4 py-3"
    >
      <Text className="text-base text-neutral-900 dark:text-neutral-100">
        {destination.label}
        {locked ? ` · ${copy.lockedLabel}` : ''}
      </Text>
    </Pressable>
  );
}

export function MoreScreen({
  copy,
  sections,
  globals,
  syncStatus,
  staleLabel,
  onSelectDestination,
}: MoreScreenProps) {
  return (
    <ScrollView testID="more-screen" className="flex-1 bg-white dark:bg-neutral-900">
      <Text className="px-4 pt-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
        {copy.moreLabel}
      </Text>
      {staleLabel ? (
        <Text
          testID="mode-shell-stale"
          className="px-4 pt-1 text-xs text-amber-700 dark:text-amber-400"
        >
          {staleLabel}
        </Text>
      ) : null}
      {sections.map((section) => (
        <View key={section.key} testID={`more-section-${section.key}`}>
          {section.label ? (
            <Text className="px-4 pt-4 text-sm font-medium text-neutral-600 dark:text-neutral-400">
              {section.label}
            </Text>
          ) : null}
          {section.destinations.map((destination) => (
            <MoreDestination
              key={destination.id}
              copy={copy}
              destination={destination}
              onSelectDestination={onSelectDestination}
            />
          ))}
        </View>
      ))}
      <View className="mt-2 border-t border-neutral-200 dark:border-neutral-800">
        {globals.map((destination) => (
          <MoreDestination
            key={destination.id}
            copy={copy}
            destination={destination}
            onSelectDestination={onSelectDestination}
          />
        ))}
      </View>
      {syncStatus ? <View className="p-4">{syncStatus}</View> : null}
    </ScrollView>
  );
}
