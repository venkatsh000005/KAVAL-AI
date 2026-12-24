import React, { forwardRef, useId } from 'react';
import { cn } from '../utils/cn';

/**
 * Form controls.
 *
 * All three controls share the same field anatomy — label, control, hint or
 * error, with `aria-describedby` wiring — so validation reads identically
 * across the 30 screens. Heights are fixed at 36px so mixed row layouts stay on
 * one baseline, and labels wrap instead of clipping when Tamil text runs long.
 */

const FIELD_BASE =
  'w-full rounded-sm border bg-inset text-ink placeholder:text-dim ' +
  'transition-colors duration-150 outline-none ' +
  'focus-visible:border-accent focus-visible:bg-surface focus-visible:ring-3 focus-visible:ring-accent/15 ' +
  'disabled:opacity-60 disabled:cursor-not-allowed';

function fieldClasses(error?: string) {
  return error
    ? cn(FIELD_BASE, 'border-danger-line focus-visible:border-danger focus-visible:ring-danger/15')
    : cn(FIELD_BASE, 'border-line hover:border-line-strong');
}

function FieldShell({
  id,
  label,
  hint,
  error,
  requiredMark,
  className,
  children,
}: {
  id: string;
  label?: string;
  hint?: string;
  error?: string;
  requiredMark?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5 min-w-0', className)}>
      {label && (
        <label htmlFor={id} className="text-[11.5px] font-medium text-secondary leading-tight">
          {label}
          {requiredMark && (
            <span className="ml-1 text-danger-text" aria-hidden>
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[11px] text-danger-text leading-tight" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[11px] text-dim leading-tight">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  fieldClassName?: string;
  labelClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, leftIcon, rightSlot, className, fieldClassName, id, required, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} requiredMark={required} className={className}>
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-2.5 text-dim" aria-hidden>
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className={cn(
            fieldClasses(error),
            'h-9 px-2.5 text-[13px]',
            Boolean(leftIcon) && 'pl-8',
            Boolean(rightSlot) && 'pr-9',
            fieldClassName,
          )}
          {...rest}
        />
        {rightSlot && <span className="absolute right-1.5 flex items-center">{rightSlot}</span>}
      </div>
    </FieldShell>
  );
});

export interface TextAreaFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  fieldClassName?: string;
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
  { label, hint, error, className, fieldClassName, id, required, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} requiredMark={required} className={className}>
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={cn(fieldClasses(error), 'px-2.5 py-2 text-[13px] leading-relaxed resize-y', fieldClassName)}
        {...rest}
      />
    </FieldShell>
  );
});

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
  fieldClassName?: string;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, options, className, fieldClassName, id, required, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} requiredMark={required} className={className}>
      <select
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={cn(fieldClasses(error), 'h-9 px-2 text-[13px] cursor-pointer appearance-none pr-7', fieldClassName)}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'right 8px center',
        }}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
});

/** Compact inline search used in toolbars, sized to sit next to buttons. */
export const SearchInput = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { leftIcon?: React.ReactNode; containerClassName?: string }
>(function SearchInput({ leftIcon, className, containerClassName, ...rest }, ref) {
  return (
    <div className={cn('relative flex items-center', containerClassName)}>
      {leftIcon && (
        <span className="pointer-events-none absolute left-2.5 text-dim" aria-hidden>
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        type="search"
        className={cn(
          'h-9 w-full rounded-sm border border-line bg-inset pl-8 pr-2.5 text-[13px] text-ink',
          'placeholder:text-dim outline-none transition-colors duration-150',
          'hover:border-line-strong focus-visible:border-accent focus-visible:bg-surface focus-visible:ring-3 focus-visible:ring-accent/15',
          className,
        )}
        {...rest}
      />
    </div>
  );
});
