import { Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

/**
 * The More launcher as a header action.
 *
 * More is not a destination of its own in the bar any more: it holds the
 * secondary entry points (purchase orders, vendor payments, receipts,
 * settings), so it lives in the header of every tab screen instead of
 * taking one of the four tab slots. The word is drawn rather than a glyph so
 * the control is tappable by its own label ("More" / "المزيد") in the capture
 * flow and readable to assistive tech, matching the tab label it replaces.
 *
 * This is a feature component, not a design-system one: it owns the route it
 * pushes. The pure views receive it as a node through `headerAction`, which
 * keeps them free of navigation.
 */
export function MoreAction() {
  const router = useRouter();
  const { t } = useTranslation();
  const label = t('more.title', 'More');
  return (
    <Pressable
      onPress={() => router.push('/more')}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID="header-more-action"
      className="min-h-11 items-center justify-center rounded-lg px-2 active:opacity-70"
    >
      <Text className="text-base font-medium text-primary">{label}</Text>
    </Pressable>
  );
}
