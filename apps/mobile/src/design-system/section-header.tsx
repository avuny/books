import { Pressable, Text, View } from 'react-native';

/**
 * Section header. Pure view: `title` / `subtitle` are already
 * translated by the caller. Optional trailing action (already
 * translated `actionLabel` + handler).
 */
export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  testID?: string;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
  testID,
}: SectionHeaderProps) {
  return (
    <View testID={testID} className="flex-row items-center justify-between gap-2">
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-base font-semibold text-foreground">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-sm text-muted-foreground">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="min-h-11 shrink-0 items-center justify-center px-2"
        >
          <Text className="text-sm font-medium text-primary">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
