import type { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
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
 * Bottom sheet. Modal with a backdrop dismiss, a drag handle, and
 * safe-area padding at the bottom. Pure view: `title` is already
 * translated by the caller. Content is the caller's children (usually
 * a list of pressable rows — see Selector).
 */
export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Already-translated title. */
  title?: string;
  children: ReactNode;
  testID?: string;
}

export function BottomSheet({ visible, onClose, title, children, testID }: BottomSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View testID={testID} className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={title}
          className="absolute inset-0 bg-overlay"
        />
        <StyledSafeAreaView edges={['bottom', 'left', 'right']} className="rounded-t-2xl bg-card">
          <View className="items-center pb-2 pt-3">
            <View className="h-1 w-10 rounded-full bg-muted-foreground/40" />
          </View>
          {title ? (
            <Text className="px-4 pb-2 text-lg font-semibold text-foreground">{title}</Text>
          ) : null}
          <View className="max-h-[70%] px-4 pb-4">{children}</View>
        </StyledSafeAreaView>
      </View>
    </Modal>
  );
}
