import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button, ButtonVariant } from './Button';
import { IconButton } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Destructive flows set this false so a stray backdrop click cannot discard work. */
  closeOnBackdrop?: boolean;
  icon?: React.ReactNode;
}

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnBackdrop = true,
  icon,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      // Trap tab focus inside the dialog while it is open.
      if (event.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-90 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-xs animate-[fadeIn_150ms_ease-out]"
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full bg-surface border border-line shadow-float outline-none',
          'rounded-t-lg sm:rounded-md max-h-[92vh] flex flex-col',
          'animate-[slideUp_200ms_var(--ease-out)]',
          SIZES[size],
        )}
      >
        <div className="flex items-start gap-3 p-4 border-b border-line">
          {icon && <span className="mt-0.5 text-accent shrink-0">{icon}</span>}
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-ink font-display">{title}</h2>
            {description && <p className="mt-1 text-[12px] text-secondary leading-relaxed">{description}</p>}
          </div>
          <IconButton label="Close dialog" onClick={onClose} size="sm">
            <X className="size-4" />
          </IconButton>
        </div>

        {children && <div className="p-4 overflow-y-auto flex-1">{children}</div>}

        {footer && <div className="p-3 px-4 border-t border-line bg-elevated flex items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  /** Extra caution: forces the officer to acknowledge consequences. */
  requireAcknowledgement?: boolean;
  acknowledgementLabel?: string;
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  tone = 'primary',
  busy,
  requireAcknowledgement,
  acknowledgementLabel,
}: ConfirmDialogProps) {
  const [acknowledged, setAcknowledged] = React.useState(false);

  useEffect(() => {
    if (open) setAcknowledged(false);
  }, [open]);

  const variant: ButtonVariant = tone === 'danger' ? 'danger' : 'primary';

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      closeOnBackdrop={!requireAcknowledgement}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={onConfirm}
            loading={busy}
            disabled={requireAcknowledgement && !acknowledged}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-secondary leading-relaxed">{body}</p>
      {requireAcknowledgement && (
        <label className="mt-3 flex items-start gap-2 text-[12px] text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-0.5 size-3.5 accent-[var(--accent)] cursor-pointer"
          />
          <span>{acknowledgementLabel}</span>
        </label>
      )}
    </Modal>
  );
}
