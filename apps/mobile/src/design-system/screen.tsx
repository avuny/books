import type { ReactElement, ReactNode } from 'react';
import { ScrollView, View, type RefreshControlProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

// `SafeAreaView` comes from react-native-safe-area-context, not
// react-native: uniwind's Metro resolver only rewrites react-native core
// imports, so a `className` on a third-party component is dropped and the
// component renders with no style at all. A `flex-1` screen then collapses
// to zero height and paints nothing while the tab bar still draws. Wrap it
// so `className` reaches it.
const StyledSafeAreaView = withUniwind(SafeAreaView);

/**
 * Screen: safe-area-aware container for a tab/route screen.
 * `header` renders above the scrollable content (usually AppHeader).
 * Set `scrollable={false}` for screens that manage their own scroll
 * (e.g. a FlatList) — content then fills the remaining space.
 * `refreshControl` is passed through to the ScrollView for
 * pull-to-refresh (e.g. the Home screen refetching its widgets).
 */
export interface ScreenProps {
  children: ReactNode;
  header?: ReactNode;
  scrollable?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  /**
   * Sticky bottom action area (submit/cancel buttons), rendered below
   * the scroll content so it never scrolls away — the same pattern
   * the item/adjustment/transfer forms use with their own ScrollView.
   * Only rendered when `scrollable` is true.
   */
  footer?: ReactNode;
  testID?: string;
}

export function Screen({
  children,
  header,
  scrollable = true,
  refreshControl,
  footer,
  testID,
}: ScreenProps) {
  return (
    <StyledSafeAreaView
      testID={testID}
      edges={['top', 'left', 'right']}
      className="flex-1 bg-background"
    >
      {header}
      {scrollable ? (
        <>
          <ScrollView
            refreshControl={refreshControl}
            contentContainerClassName="grow px-4 pb-6 pt-2"
            keyboardShouldPersistTaps="handled"
            className="flex-1"
          >
            {children}
          </ScrollView>
          {footer ? (
            <View className="border-t border-border bg-card px-4 py-3">
              {footer}
            </View>
          ) : null}
        </>
      ) : (
        <View className="flex-1 px-4 pb-6 pt-2">{children}</View>
      )}
    </StyledSafeAreaView>
  );
}
