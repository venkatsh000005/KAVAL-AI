import React from 'react';
import { cn } from '../utils/cn';

export type Tone = 'neutral' | 'gold' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<Tone, string> = {
  neutral: 'bg-inset text-secondary border-line',
  gold: 'bg-gold-wash text-gold border-gold/35',
  accent: 'bg-accent-wash text-accent border-accent/35',
  success: 'bg-success-wash text-success border-success/30',
  warning: 'bg-warning-wash text-warning border-warning/30',
  danger: 'bg-danger-wash text-danger-text border-danger/30',
  info: 'bg-info-wash text-info border-info/30',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** Square badges carry enum state; pill badges carry counts in filters. */
  shape?: 'square' | 'pill';
  dot?: boolean;
  mono?: boolean;
}

export function Badge({ tone = 'neutral', shape = 'square', dot, mono, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] leading-4',
        shape === 'pill' ? 'rounded-full px-2' : 'rounded-xs',
        mono && 'font-mono tracking-normal normal-case',
        TONES[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span className="size-1.5 rounded-full bg-current shrink-0" aria-hidden />}
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------------------
   Domain mapping — keeps priority/status colouring identical on every screen
   instead of each page inventing its own thresholds.
   ------------------------------------------------------------------------ */

const PRIORITY_TONE: Record<string, Tone> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

const STATUS_TONE: Record<string, Tone> = {
  pending: 'warning',
  escalated: 'danger',
  verified: 'success',
  dismissed: 'neutral',
  analysed: 'accent',
  completed: 'success',
  processing: 'accent',
  failed: 'danger',
  online: 'success',
  offline: 'neutral',
};

export function PriorityBadge({ priority, label }: { priority: string | null | undefined; label: string }) {
  const key = (priority ?? '').toLowerCase();
  return (
    <Badge tone={PRIORITY_TONE[key] ?? 'neutral'} dot>
      {label}
    </Badge>
  );
}

export function StatusBadge({ status, label }: { status: string | null | undefined; label: string }) {
  const key = (status ?? '').toLowerCase();
  return <Badge tone={STATUS_TONE[key] ?? 'neutral'}>{label}</Badge>;
}

/** Monospace identifier chip used for complaint refs, IPs and hashes. */
export function RefChip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-block rounded-xs border border-line bg-inset px-1.5 py-0.5 font-mono text-[11px] text-secondary tabular-nums',
        className,
      )}
    >
      {children}
    </span>
  );
}
