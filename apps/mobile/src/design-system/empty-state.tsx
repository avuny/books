import { Text, View } from 'react-native';
import { Button } from './button';

/**
 * Empty state. Pure view: all strings are already translated by the
 * caller. `glyph` is an optional text glyph (e.g. '⌕'); never an emoji.
 */
export interface EmptyStateProps {
  /** Already-translated title. */
  title: string;
  /** Already-translated description. */
  description?: string;
  glyph?: string;
  /** Already-translated action label. Shown only with `onActionPress`. */
  actionLabel?: string;
  onActionPress?: () => void;
  testID?: string;
}

export function EmptyState({ title, description, glyph, actionLabel, onActionPress, testID }: EmptyStateProps) {
  return (
    <View testID={testID} className="items-center gap-2 px-6 py-16">
      {glyph ? (
        <Text aria-hidden className="text-4xl text-muted-foreground">
          {glyph}
        </Text>
      ) : null}
      <Text className="text-center text-base font-medium text-foreground">{title}</Text>
      {description ? (
        <Text className="text-center text-sm text-muted-foreground">{description}</Text>
      ) : null}
      {actionLabel && onActionPress ? (
        <View className="mt-2">
          <Button label={actionLabel} variant="secondary" onPress={onActionPress} />
        </View>
      ) : null}
    </View>
  );
}
