import React from 'react';
import { cn } from '../utils/cn';
import { Skeleton } from './States';

/**
 * Metric tile for the command center.
 *
 * The value is the subject of the tile: display face, tabular figures, tight
 * tracking. The label sits above it as a quiet caption and an optional footnote
 * carries the qualifier that stops the number being misread (for example
 * "reported, not verified").
 */
export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  footnote?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'gold' | 'accent' | 'danger' | 'success';
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

const TONE_ACCENT: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'text-secondary',
  gold: 'text-gold',
  accent: 'text-accent',
  danger: 'text-danger-text',
  success: 'text-success',
};

const TONE_VALUE: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'text-ink',
  gold: 'text-gold',
  accent: 'text-ink',
  danger: 'text-danger-text',
  success: 'text-ink',
};

export function StatTile({ label, value, footnote, icon, tone = 'default', loading, onClick, className }: StatTileProps) {
  const Element = onClick ? 'button' : 'div';
  return (
    <Element
      onClick={onClick}
      className={cn(
        'group relative flex flex-col justify-between gap-2.5 overflow-hidden rounded-md border border-line bg-surface p-3.5 text-left shadow-card',
        onClick && 'cursor-pointer transition-colors duration-150 hover:border-line-strong hover:bg-elevated',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase leading-tight tracking-[0.14em] text-dim font-mono">
          {label}
        </span>
        {icon && <span className={cn('shrink-0', TONE_ACCENT[tone])}>{icon}</span>}
      </div>

      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <span
          className={cn(
            'font-display text-[26px] font-semibold leading-none tracking-tight tabular-nums',
            TONE_VALUE[tone],
          )}
        >
          {value}
        </span>
      )}

      {footnote && (
        <span className="text-[10.5px] leading-tight text-dim truncate" title={footnote}>
          {footnote}
        </span>
      )}
    </Element>
  );
}
