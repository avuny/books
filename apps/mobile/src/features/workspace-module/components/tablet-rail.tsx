import { Pressable, Text, View } from 'react-native';
import type {
  MobileShellCopy,
  MobileShellDestination,
  MobileShellModeOption,
} from '../types';
import { ModeSelector } from './mode-selector';

/**
 * Pure tablet rail (#623 slice 1): selector at the head, then the
 * mode's destinations and the globals. The rail sits at the start
 * edge — the container lays it out with start/end, so RTL mirrors
 * it without left/right anywhere. Locked destinations render as
 * disabled signposts and never fire the callback.
 */
export interface TabletRailProps {
  copy: MobileShellCopy;
  modes: MobileShellModeOption[];
  destinations: MobileShellDestination[];
  globals: MobileShellDestination[];
  activeDestinationId?: string;
  staleLabel?: string;
  onSelectMode: (modeId: string) => void;
  onSelectDestination: (destination: MobileShellDestination) => void;
}

function RailDestination({
  copy,
  destination,
  active,
  onSelectDestination,
}: {
  copy: Pick<MobileShellCopy, 'lockedLabel'>;
  destination: MobileShellDestination;
  active: boolean;
  onSelectDestination: (destination: MobileShellDestination) => void;
}) {
  const locked = !!destination.locked;
  return (
    <Pressable
      testID={`rail-${destination.id}`}
      accessibilityRole="button"
      accessibilityLabel={
        locked ? `${destination.label}, ${copy.lockedLabel}` : destination.label
      }
      accessibilityState={{ selected: active, disabled: locked }}
      disabled={locked}
      onPress={() => onSelectDestination(destination)}
      className="px-3 py-2"
    >
      <Text className="text-sm text-neutral-900 dark:text-neutral-100">
        {destination.label}
        {locked ? ` · ${copy.lockedLabel}` : ''}
      </Text>
    </Pressable>
  );
}

export function TabletRail({
  copy,
  modes,
  destinations,
  globals,
  activeDestinationId,
  staleLabel,
  onSelectMode,
  onSelectDestination,
}: TabletRailProps) {
  return (
    <View
      testID="tablet-rail"
      className="w-60 border-e border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900"
    >
      <ModeSelector copy={copy} modes={modes} onSelectMode={onSelectMode} staleLabel={staleLabel} />
      <View className="mt-3">
        {destinations.map((destination) => (
          <RailDestination
            key={destination.id}
            copy={copy}
            destination={destination}
            active={destination.id === activeDestinationId}
            onSelectDestination={onSelectDestination}
          />
        ))}
      </View>
      <View className="mt-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
        {globals.map((destination) => (
          <RailDestination
            key={destination.id}
            copy={copy}
            destination={destination}
            active={destination.id === activeDestinationId}
            onSelectDestination={onSelectDestination}
          />
        ))}
      </View>
    </View>
  );
}
