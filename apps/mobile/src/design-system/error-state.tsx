import { Text, View } from 'react-native';
import { Button } from './button';

/**
 * Error state. Pure view: `message` is the already-localized server
 * message (never a raw error code); `retryLabel` is already translated.
 */
export interface ErrorStateProps {
  /** Already-localized error message. */
  message: string;
  /** Already-translated retry label. */
  retryLabel: string;
  onRetry: () => void;
  testID?: string;
}

export function ErrorState({ message, retryLabel, onRetry, testID }: ErrorStateProps) {
  return (
    <View testID={testID} className="items-center gap-3 px-6 py-16">
      <Text accessibilityRole="alert" className="text-center text-sm text-destructive">
        {message}
      </Text>
      <Button label={retryLabel} variant="secondary" onPress={onRetry} />
    </View>
  );
}
