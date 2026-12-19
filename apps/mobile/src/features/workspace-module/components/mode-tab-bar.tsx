import { Pressable, Text, View } from 'react-native';
import type { MobileShellCopy, MobileShellDestination } from '../types';

/**
 * Pure phone tab bar (#623 slice 1): the selected mode's declared
 * primaries plus More. Primaries arrive already capped and
 * dual-gated from the derivation; this view invents nothing.
 */
export interface ModeTabBarProps {
  copy: Pick<MobileShellCopy, 'moreLabel'>;
  primaries: MobileShellDestination[];
  activeDestinationId?: string;
  onSelectDestination: (destination: MobileShellDestination) => void;
  onSelectMore: () => void;
}

export function ModeTabBar({
  copy,
  primaries,
  activeDestinationId,
  onSelectDestination,
  onSelectMore,
}: ModeTabBarProps) {
  return (
    <View
      testID="mode-tab-bar"
      className="flex-row border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900"
    >
      {primaries.map((destination) => (
        <Pressable
          key={destination.id}
          testID={`mode-tab-${destination.id}`}
          accessibilityRole="tab"
          accessibilityLabel={destination.label}
          accessibilityState={{ selected: destination.id === activeDestinationId }}
          onPress={() => onSelectDestination(destination)}
          className="flex-1 items-center px-2 py-2"
        >
          <Text className="text-xs text-neutral-900 dark:text-neutral-100">
            {destination.label}
          </Text>
        </Pressable>
      ))}
      <Pressable
        testID="mode-tab-more"
        accessibilityRole="tab"
        accessibilityLabel={copy.moreLabel}
        accessibilityState={{ selected: activeDestinationId === 'more' }}
        onPress={onSelectMore}
        className="flex-1 items-center px-2 py-2"
      >
        <Text className="text-xs text-neutral-900 dark:text-neutral-100">
          {copy.moreLabel}
        </Text>
      </Pressable>
    </View>
  );
}
