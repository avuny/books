import { Pressable, ScrollView, Text } from 'react-native';

/**
 * Filter chips. Pure view: `label`s are already translated by the
 * caller. Selected chip uses the primary token; unselected uses the
 * card surface. Horizontally scrollable so a long option list never
 * overflows a narrow screen.
 */
export interface FilterChipOption {
  value: string;
  /** Already-translated label. */
  label: string;
}

export interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export function FilterChip({
  label,
  selected,
  onPress,
  disabled = false,
  accessibilityLabel,
  testID,
}: FilterChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      testID={testID}
      className={`min-h-11 shrink-0 items-center justify-center rounded-full border px-4 ${
        selected ? 'border-primary bg-primary' : 'border-border bg-card'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <Text
        className={`text-sm font-medium ${selected ? 'text-primary-foreground' : 'text-foreground'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface FilterChipsProps {
  options: readonly FilterChipOption[];
  /** Selected value, or null for "all". */
  selectedValue: string | null;
  onSelect: (value: string | null) => void;
  testID?: string;
}

export function FilterChips({ options, selectedValue, onSelect, testID }: FilterChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      testID={testID}
      contentContainerClassName="flex-row gap-2 py-1 pe-1"
    >
      {options.map((option) => (
        <FilterChip
          key={option.value}
          label={option.label}
          selected={selectedValue === option.value}
          onPress={() => onSelect(option.value)}
        />
      ))}
    </ScrollView>
  );
}
