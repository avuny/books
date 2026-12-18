import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

/**
 * Card. Pure container with the semantic card surface. Pass extra
 * layout classes via `className`; keep colour classes semantic.
 */
export interface CardProps {
  children: ReactNode;
  className?: string;
  testID?: string;
}

export function Card({ children, className = '', testID }: CardProps) {
  return (
    <View
      testID={testID}
      className={`rounded-xl border border-border bg-card p-4 ${className}`}
    >
      {children}
    </View>
  );
}
