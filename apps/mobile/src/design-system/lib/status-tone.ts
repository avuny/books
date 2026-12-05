/**
 * Status -> tone mapping for StatusBadge. Pure (no React Native import)
 * so vitest can test it without native mocks. Matching is
 * case-insensitive and ignores separators, so 'in_progress',
 * 'in-progress' and 'InProgress' all map the same way. Unknown
 * statuses fall back to 'muted' — a new server status never renders
 * a missing-key string or an unstyled badge.
 */
export type StatusTone = 'success' | 'warning' | 'destructive' | 'info' | 'muted';

const TONE_BY_STATUS: Readonly<Record<string, StatusTone>> = {
  active: 'success',
  approved: 'success',
  completed: 'success',
  confirmed: 'success',
  delivered: 'success',
  paid: 'success',
  posted: 'success',
  received: 'success',
  reconciled: 'success',
  awaiting: 'warning',
  draft: 'warning',
  inprogress: 'warning',
  partial: 'warning',
  partiallypaid: 'warning',
  pending: 'warning',
  processing: 'warning',
  cancelled: 'destructive',
  expired: 'destructive',
  failed: 'destructive',
  overdue: 'destructive',
  rejected: 'destructive',
  unpaid: 'destructive',
  void: 'destructive',
  new: 'info',
  ordered: 'info',
  scheduled: 'info',
  shipped: 'info',
};

export function normalizeStatus(status: string): string {
  return status.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function getStatusTone(status: string): StatusTone {
  return TONE_BY_STATUS[normalizeStatus(status)] ?? 'muted';
}

/** Semantic-token classes per tone (tinted background, tone text).
 * Container and text are separate: React Native Text does not inherit
 * colour from its parent View, so each half goes on its own element. */
export const statusToneContainerClassNames: Record<StatusTone, string> = {
  success: 'border-success/30 bg-success/10',
  warning: 'border-warning/30 bg-warning/10',
  destructive: 'border-destructive/30 bg-destructive/10',
  info: 'border-info/30 bg-info/10',
  muted: 'border-border bg-muted',
};

export const statusToneTextClassNames: Record<StatusTone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
  info: 'text-info',
  muted: 'text-muted-foreground',
};
