import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

/**
 * Success toast. One `ToastHost` is mounted at the root layout (above
 * the route stack), and any container shows a message with `showToast`.
 * The host survives navigation, so a form can toast and then go back —
 * the message is seen on the destination screen. Auto-dismisses after
 * a few seconds; no new dependency.
 *
 * The message is already translated by the caller. Semantic tokens
 * only (`bg-card`, `border-border`, `text-foreground`); the pill is
 * symmetric (`inset-x`) so it is RTL-safe.
 */
type ToastListener = (message: string | null) => void;

const listeners = new Set<ToastListener>();

/** Show a success toast over the current screen. */
export function showToast(message: string): void {
  listeners.forEach((listener) => listener(message));
}

export interface ToastHostProps {
  /** Milliseconds before the toast dismisses itself. */
  durationMs?: number;
}

export function ToastHost({ durationMs = 3500 }: ToastHostProps) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const listener: ToastListener = (next) => setMessage(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs]);

  if (!message) return null;
  return (
    <View
      pointerEvents="none"
      testID="toast"
      accessibilityLiveRegion="polite"
      className="absolute inset-x-4 bottom-6 items-center"
    >
      <View className="flex-row items-center gap-2 rounded-full border border-border bg-card px-4 py-3">
        <Text aria-hidden className="text-base text-primary">
          ✓
        </Text>
        <Text className="shrink text-sm font-medium text-foreground">{message}</Text>
      </View>
    </View>
  );
}
