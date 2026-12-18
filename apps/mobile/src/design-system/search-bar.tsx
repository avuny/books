import { Text, TextInput, View } from 'react-native';

/**
 * Search bar. Pure view: `placeholder` is already translated by the
 * caller. The magnifier is a text glyph (⌕), not an emoji or an icon
 * dependency. `accessibilityLabel` defaults to the placeholder.
 */
export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  /** Already-translated placeholder. */
  placeholder: string;
  accessibilityLabel?: string;
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  testID?: string;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  onSubmitEditing,
  autoFocus = false,
  testID,
}: SearchBarProps) {
  return (
    <View className="min-h-11 flex-row items-center gap-2 rounded-lg border border-border bg-card px-3">
      <Text aria-hidden className="text-lg text-muted-foreground">
        ⌕
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
        returnKeyType="search"
        accessibilityRole="search"
        accessibilityLabel={accessibilityLabel ?? placeholder}
        testID={testID}
        className="min-h-11 flex-1 text-base text-foreground"
      />
    </View>
  );
}
