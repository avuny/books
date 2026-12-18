import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variantClassNames: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  secondary: 'border border-border bg-secondary',
  ghost: 'bg-transparent',
  danger: 'bg-destructive',
};

/** Text colour per variant — kept separate: RN Text does not inherit
 * colour from its parent Pressable. */
const variantTextClassNames: Record<ButtonVariant, string> = {
  primary: 'text-primary-foreground',
  secondary: 'text-secondary-foreground',
  ghost: 'text-foreground',
  danger: 'text-destructive-foreground',
};

const sizeClassNames: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-11 px-4 text-base',
  lg: 'min-h-12 px-5 text-base',
};

/**
 * Button. Pure view: `label` is already translated by the caller.
 * All sizes meet the 44pt minimum touch target except `sm`, which is
 * for dense inline use only (still 36pt — do not use it for primary
 * actions on a phone screen).
 */
export interface ButtonProps {
  /** Already-translated label. */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      testID={testID}
      className={`flex-row items-center justify-center rounded-lg ${variantClassNames[variant]} ${sizeClassNames[size]} ${inactive ? 'opacity-50' : ''}`}
    >
      {loading ? <ActivityIndicator size="small" /> : null}
      <Text
        className={`font-medium ${variantTextClassNames[variant]} ${loading ? 'ms-2' : ''}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
