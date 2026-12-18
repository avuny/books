import { Modal, Text, View } from 'react-native';
import { Button } from './button';

/**
 * Confirm/cancel dialog. Pure view: all strings are already translated
 * by the caller. `destructive` renders the confirm button in the
 * danger variant (deletes, cancels). `loading` disables both buttons
 * while the confirm action runs.
 */
export interface DialogProps {
  visible: boolean;
  /** Already-translated title. */
  title: string;
  /** Already-translated description. */
  description: string;
  /** Already-translated confirm label. */
  confirmLabel: string;
  /** Already-translated cancel label. */
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  loading?: boolean;
  testID?: string;
}

export function Dialog({
  visible,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
  loading = false,
  testID,
}: DialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View
        testID={testID}
        className="flex-1 items-center justify-center bg-overlay px-6"
      >
        <View className="w-full rounded-xl border border-border bg-card p-4">
          <Text className="text-lg font-semibold text-foreground">{title}</Text>
          <Text className="mt-1 text-sm text-muted-foreground">{description}</Text>
          <View className="mt-4 flex-row justify-end gap-2">
            <Button label={cancelLabel} variant="ghost" onPress={onCancel} disabled={loading} />
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
              loading={loading}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
