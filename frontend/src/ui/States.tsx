import React from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw, ShieldOff } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './Button';
import { Card } from './Card';

/**
 * System states:  loading, empty, error, forbidden.
 *
 * Every workspace renders one of these instead of an empty table or a silent
 * failure, and each states the fact plainly — what is missing, and what the
 * officer can do next.
 */

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={cn('animate-pulse rounded-xs bg-[var(--surface-hover)]', className)} style={style}
      aria-hidden
    />
  );
}

export function StatSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index} className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-2.5 w-32" />
        </Card>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 220 }: { height?: number }) {
  return (
    <div className="flex items-end gap-2 px-1" style={{ height }} aria-hidden>
      {[38, 62, 48, 82, 56, 70, 44, 90, 58].map((value, index) => (
        <Skeleton key={index} className="flex-1" style={{ height: `${value}%` } as React.CSSProperties} />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="divide-y divide-[var(--line)]" aria-hidden>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-4 px-3 py-3">
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <Skeleton
              key={columnIndex}
              className={cn('h-3', columnIndex === 0 ? 'w-32' : columnIndex === columns - 1 ? 'w-16 ml-auto' : 'flex-1')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16" role="status" aria-live="polite">
      <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
      <p className="text-[12.5px] text-secondary">{label}</p>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  body?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ title, body, action, icon, className, compact }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-8 px-4' : 'py-14 px-6',
        className,
      )}
    >
      <div className="mb-3 grid size-11 place-items-center rounded-md border border-line bg-inset text-dim">
        {icon ?? <Inbox className="size-5" />}
      </div>
      <h3 className="text-[13.5px] font-semibold text-ink font-display">{title}</h3>
      {body && <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-secondary">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title: string;
  body?: string;
  detail?: string;
  onRetry?: () => void;
  retryLabel: string;
  className?: string;
}

export function ErrorState({ title, body, detail, onRetry, retryLabel, className }: ErrorStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-14 px-6 text-center', className)} role="alert">
      <div className="mb-3 grid size-11 place-items-center rounded-md border border-danger-line bg-danger-wash text-danger-text">
        <AlertTriangle className="size-5" />
      </div>
      <h3 className="text-[13.5px] font-semibold text-ink font-display">{title}</h3>
      {body && <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-secondary">{body}</p>}
      {detail && (
        <code className="mt-2.5 max-w-full overflow-x-auto rounded-xs border border-line bg-inset px-2 py-1 font-mono text-[11px] text-dim">
          {detail}
        </code>
      )}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry} leftIcon={<RefreshCw className="size-3.5" />}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function ForbiddenState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="mb-3 grid size-11 place-items-center rounded-md border border-line bg-inset text-dim">
        <ShieldOff className="size-5" />
      </div>
      <h3 className="text-[13.5px] font-semibold text-ink font-display">{title}</h3>
      <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-secondary">{body}</p>
    </div>
  );
}

/** Route-level fallback while a lazily imported workspace chunk loads. */
export function RouteFallback() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-3.5 w-96 max-w-full" />
      <StatSkeletonGrid />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card>
          <Skeleton className="h-3.5 w-40 mb-4" />
          <ChartSkeleton />
        </Card>
        <Card>
          <Skeleton className="h-3.5 w-40 mb-4" />
          <TableSkeleton rows={5} columns={3} />
        </Card>
      </div>
    </div>
  );
}
