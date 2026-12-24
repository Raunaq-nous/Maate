// ============================================
// Maate Design System — Waiting shapes
// ============================================

import { cn } from '@/lib/utils';
import * as React from 'react';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('animate-pulse rounded-2xl bg-chip', className)} {...props} />;
}

export function RowsSkeleton({ n = 3, label = 'Loading' }: { n?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-4">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  );
}
