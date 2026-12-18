import type { KeyboardTypeOptions, ReturnKeyTypeOptions } from 'react-native';
import { Text, TextInput, View } from 'react-native';

/**
 * Labelled text input. Pure view: `label`, `placeholder` and `error`
 * are already translated by the caller. `keyboardType` (and the other
 * RN TextInput behaviours) pass straight through to the native input.
 */
export interface TextInputProps {
  /** Already-translated label. */
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Already-translated placeholder. */
  placeholder?: string;
  /** Already-translated error message; renders under the field. */
  error?: string | null;
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: ReturnKeyTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  multiline?: boolean;
  editable?: boolean;
  autoFocus?: boolean;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

export function AppTextInput({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  keyboardType = 'default',
  returnKeyType,
  secureTextEntry = false,
  autoCapitalize = 'sentences',
  autoCorrect = true,
  multiline = false,
  editable = true,
  autoFocus = false,
  onBlur,
  onSubmitEditing,
  accessibilityLabel,
  testID,
}: TextInputProps) {
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-foreground">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        keyboardType={keyboardType}
        returnKeyType={returnKeyType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        multiline={multiline}
        editable={editable}
        autoFocus={autoFocus}
        onBlur={onBlur}
        onSubmitEditing={onSubmitEditing}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: !editable }}
        testID={testID}
        className={`min-h-11 rounded-lg border bg-card px-3 text-base text-foreground ${
          error ? 'border-destructive' : 'border-border'
        }`}
      />
      {error ? (
        <Text accessibilityRole="alert" className="text-sm text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// Short alias: the design system exports this as `TextInput`.
export { AppTextInput as TextInput };
