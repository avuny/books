import { Pressable, Text, View } from 'react-native';
import type { MobileShellCopy, MobileShellModeOption } from '../types';

/**
 * Pure mode selector (#623 slice 1): copy + options + callback in,
 * no hooks, no navigation, no hard-coded strings. testIDs are
 * pinned from day one so Maestro flows can target them.
 */
export interface ModeSelectorProps {
  copy: Pick<MobileShellCopy, 'selectorLabel'>;
  /** Present only over cached presentation (#623 slice 2). */
  staleLabel?: string;
  modes: MobileShellModeOption[];
  onSelectMode: (modeId: string) => void;
}

export function ModeSelector({ copy, modes, onSelectMode, staleLabel }: ModeSelectorProps) {
  return (
    <View testID="mode-selector" accessibilityLabel={copy.selectorLabel}>
      <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
        {copy.selectorLabel}
      </Text>
      {staleLabel ? (
        <Text
          testID="mode-shell-stale"
          className="mt-1 text-xs text-amber-700 dark:text-amber-400"
        >
          {staleLabel}
        </Text>
      ) : null}
      <View className="mt-1 flex-row flex-wrap">
        {modes.map((mode) => (
          <Pressable
            key={`${mode.applicationKey}:${mode.modeId}`}
            testID={`mode-option-${mode.modeId}`}
            accessibilityRole="button"
            accessibilityLabel={mode.label}
            accessibilityState={{ selected: mode.active }}
            onPress={() => onSelectMode(mode.modeId)}
            className={
              mode.active
                ? 'me-2 rounded-full bg-neutral-900 px-3 py-1 dark:bg-neutral-100'
                : 'me-2 rounded-full border border-neutral-300 px-3 py-1 dark:border-neutral-700'
            }
          >
            <Text
              className={
                mode.active
                  ? 'text-sm font-semibold text-neutral-50 dark:text-neutral-900'
                  : 'text-sm text-neutral-900 dark:text-neutral-100'
              }
            >
              {mode.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
