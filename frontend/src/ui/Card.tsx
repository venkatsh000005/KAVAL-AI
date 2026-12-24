import React from 'react';
import { cn } from '../utils/cn';

/**
 * Surfaces.
 *
 * `Card` is the single container vocabulary for the whole application: a
 * hairline border, one elevation step, and no decorative shadow stacking. Data
 * that belongs together shares one card; the layout does not degrade into a
 * grid of unrelated equal-weight boxes.
 */

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Removes padding so inner tables and charts can bleed to the edge. */
  flush?: boolean;
  tone?: 'default' | 'elevated' | 'inset';
  interactive?: boolean;
}

export function Card({ flush, tone = 'default', interactive, className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-md border border-line shadow-card',
        tone === 'default' && 'bg-surface',
        tone === 'elevated' && 'bg-elevated',
        tone === 'inset' && 'bg-inset',
        !flush && 'p-4',
        interactive &&
          'transition-colors duration-150 hover:border-line-strong hover:bg-elevated cursor-pointer',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: React.ReactNode;
  /** Short factual qualifier — a count, a scope, a timestamp. Never a metaphor. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  /** Section headings use the display face; row headings stay in body type. */
  as?: 'h2' | 'h3';
}

export function CardHeader({ title, meta, actions, icon, className, as = 'h2' }: CardHeaderProps) {
  const Heading = as;
  return (
    <div className={cn('flex items-start justify-between gap-3 mb-3', className)}>
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && <span className="mt-0.5 text-accent shrink-0">{icon}</span>}
        <div className="min-w-0">
          <Heading className="text-[13px] font-semibold tracking-[0.01em] text-ink truncate font-display">
            {title}
          </Heading>
          {meta && <div className="mt-0.5 text-[11px] text-secondary font-mono tracking-tight">{meta}</div>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

/** A section label that separates bands of a workspace. */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'text-[10px] font-semibold uppercase tracking-[0.18em] text-dim font-mono',
        className,
      )}
    >
      {children}
    </div>
  );
}
