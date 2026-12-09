import { Text, View } from 'react-native';
import { Button } from './button';
import { Card } from './card';

/**
 * Loading skeleton. A muted block; size it with `className`
 * (e.g. "h-6 w-1/2"). Wrap with aria-busy on the loading container.
 * No shimmer animation — Uniwind has no guaranteed pulse on native.
 */
export interface LoadingSkeletonProps {
  className?: string;
  testID?: string;
}

export function LoadingSkeleton({ className = 'h-4 w-full', testID }: LoadingSkeletonProps) {
  return <View testID={testID} className={`rounded-lg bg-muted ${className}`} />;
}

/** Skeleton shaped like a MetricCard: label line, value line, sub line. */
export function SkeletonCard({ testID }: { testID?: string }) {
  return (
    <Card testID={testID}>
      <LoadingSkeleton className="h-4 w-1/3" />
      <LoadingSkeleton className="mt-2 h-7 w-2/3" />
      <LoadingSkeleton className="mt-2 h-4 w-1/2" />
    </Card>
  );
}
