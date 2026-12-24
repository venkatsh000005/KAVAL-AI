import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap rounded-sm ' +
  'transition-[background-color,border-color,color,box-shadow,filter,transform] duration-150 ' +
  'select-none cursor-pointer disabled:opacity-45 disabled:pointer-events-none ' +
  'active:translate-y-px';

const VARIANTS: Record<ButtonVariant, string> = {
  /* Metallic gold is reserved for the single decisive action on a surface. */
  primary:
    'text-[#081C40] font-semibold [background-image:var(--gradient-gold)] ' +
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_20px_-10px_rgba(212,175,55,0.6)] ' +
    'hover:brightness-110',
  secondary:
    'bg-surface text-ink border border-line hover:bg-hover hover:border-line-strong shadow-[0_1px_2px_rgba(8,13,23,0.06)]',
  ghost: 'text-secondary hover:text-ink hover:bg-hover',
  danger: 'bg-danger text-white font-semibold hover:brightness-115 shadow-[0_8px_20px_-12px_rgba(165,0,33,0.8)]',
  quiet: 'text-accent hover:bg-accent-wash',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-[13px]',
  lg: 'h-11 px-5 text-sm',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading = false, leftIcon, rightIcon, fullWidth, className, children, disabled, ...rest },
  ref,
) {
  const iconNode = loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : leftIcon;
  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BASE, VARIANTS[variant], SIZES[size], fullWidth && 'w-full', className)}
      {...rest}
    >
      {iconNode}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

/** Square icon-only button used in toolbars and table rows. */
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        BASE,
        VARIANTS[variant],
        size === 'sm' ? 'size-7 rounded-sm' : 'size-8 rounded-sm',
        'shrink-0',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
