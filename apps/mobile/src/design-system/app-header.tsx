import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

/**
 * App header. Pure view: `title` / `subtitle` are already translated
 * by the caller. `backLabel` is the translated accessibility label for
 * the back button — required when `onBack` is given (no hard-coded
 * strings). The back glyph flips in RTL via rtl:rotate-180.
 * `actions` is the trailing slot (e.g. an org switcher button).
 */
export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
}

export function AppHeader({ title, subtitle, onBack, backLabel, actions }: AppHeaderProps) {
  return (
    <View className="flex-row items-center gap-2 px-4 pb-2 pt-1">
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          className="min-h-11 min-w-11 items-center justify-center rounded-lg"
        >
          <Text className="text-2xl text-foreground rtl:rotate-180">‹</Text>
        </Pressable>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-xl font-semibold text-foreground">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions}
    </View>
  );
}
