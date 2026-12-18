import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import {
  getStatusTone,
  statusToneContainerClassNames,
  statusToneTextClassNames,
  type StatusTone,
} from './lib/status-tone';

export type { StatusTone } from './lib/status-tone';
export { getStatusTone } from './lib/status-tone';

/**
 * Status badge. Pure view: `label` is already translated by the caller;
 * `status` is the raw domain status (e.g. 'paid', 'draft') mapped to a
 * semantic tone. Pass `tone` to override the mapping.
 */
export interface StatusBadgeProps {
  status: string;
  /** Already-translated label. */
  label: string;
  tone?: StatusTone;
}

export function StatusBadge({ status, label, tone }: StatusBadgeProps) {
  const resolved = tone ?? getStatusTone(status);
  return (
    <View
      className={`shrink-0 rounded-full border px-2.5 py-1 ${statusToneContainerClassNames[resolved]}`}
    >
      <Text className={`text-xs font-medium leading-4 ${statusToneTextClassNames[resolved]}`}>
        {label}
      </Text>
    </View>
  );
}
