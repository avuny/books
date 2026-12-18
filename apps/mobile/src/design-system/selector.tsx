import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BottomSheet } from './bottom-sheet';
import { filterSelectorOptions } from './lib/selector-options';
import { SearchBar } from './search-bar';

export { filterSelectorOptions } from './lib/selector-options';

/**
 * Selector: a pressable row that opens a BottomSheet list. Pure view:
 * all strings are already translated by the caller. The selected
 * option shows a check glyph (✓); the chevron is a text glyph (›)
 * that flips in RTL.
 *
 * Search: long lists get a SearchBar inside the sheet (reuse of the
 * shared `SearchBar`) that filters the loaded options client-side by
 * label. Short lists (5 or fewer options) show no search input — there
 * is nothing to find. Set `searchable={false}` on a picker whose
 * parent already narrows the options with its own SearchBar (the
 * sales-order customer/item and customer-payment customer pickers),
 * so the list is not filtered twice.
 */
export interface SelectorOption {
  value: string;
  /** Already-translated label. */
  label: string;
}

/** Above this many options the sheet shows its search input. */
const SEARCH_THRESHOLD = 5;

export interface SelectorProps {
  /** Already-translated field label. */
  label: string;
  /** Already-translated sheet title. */
  title: string;
  /** Already-translated placeholder shown when nothing is selected. */
  placeholder: string;
  options: readonly SelectorOption[];
  value: string | null;
  onSelect: (value: string) => void;
  disabled?: boolean;
  /** Already-translated search placeholder; falls back to `placeholder`. */
  searchPlaceholder?: string;
  /** False when the parent already filters the options (outer SearchBar). Defaults to true. */
  searchable?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export function Selector({
  label,
  title,
  placeholder,
  options,
  value,
  onSelect,
  disabled = false,
  searchPlaceholder,
  searchable = true,
  accessibilityLabel,
  testID,
}: SelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value) ?? null;
  const showSearch = searchable && options.length > SEARCH_THRESHOLD;
  const visibleOptions = useMemo(
    () => (showSearch ? filterSelectorOptions(options, query) : options),
    [options, query, showSearch],
  );

  const close = () => {
    setQuery('');
    setOpen(false);
  };

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-foreground">{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled, expanded: open }}
        testID={testID}
        className={`min-h-11 flex-row items-center justify-between rounded-lg border border-border bg-card px-3 ${disabled ? 'opacity-50' : ''}`}
      >
        <Text
          numberOfLines={1}
          className={`flex-1 text-base ${selected ? 'text-foreground' : 'text-muted-foreground'}`}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Text aria-hidden className="text-xl text-muted-foreground rtl:rotate-180">
          ›
        </Text>
      </Pressable>
      <BottomSheet visible={open} onClose={close} title={title}>
        {showSearch ? (
          <View className="pb-2">
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder={searchPlaceholder ?? placeholder}
              testID={testID ? `${testID}-search` : undefined}
            />
          </View>
        ) : null}
        <ScrollView>
          {visibleOptions.map((option) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onSelect(option.value);
                  close();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                className="min-h-11 flex-row items-center justify-between border-b border-border py-3 active:bg-muted"
              >
                <Text className="flex-1 text-base text-foreground">{option.label}</Text>
                {isSelected ? (
                  <Text aria-hidden className="text-base text-primary">
                    ✓
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}
