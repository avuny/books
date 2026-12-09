import type { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
        <SafeAreaView edges={['bottom', 'left', 'right']} className="rounded-t-2xl bg-card">
          <View className="items-center pb-2 pt-3">
            <View className="h-1 w-10 rounded-full bg-muted-foreground/40" />
          </View>
          {title ? (
            <Text className="px-4 pb-2 text-lg font-semibold text-foreground">{title}</Text>
          ) : null}
          <View className="max-h-[70%] px-4 pb-4">{children}</View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
