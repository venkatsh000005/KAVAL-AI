import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../utils/cn';

/**
 * Toast notifications.
 *
 * Replaces the ad-hoc toast array that previously lived inside App.tsx. The
 * provider also exposes the legacy `notify(type, message)` signature so the
 * page modules can be migrated one at a time without a flag day.
 */

export type ToastKind = 'success' | 'error' | 'info';

interface ToastRecord {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  push: (kind: ToastKind, message: string) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  /** Legacy signature used by pre-redesign page modules. */
  notify: (kind: ToastKind, message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const ICONS: Record<ToastKind, React.ReactNode> = {
  success: <CheckCircle2 className="size-4 text-success" />,
  error: <AlertTriangle className="size-4 text-danger-text" />,
  info: <Info className="size-4 text-accent" />,
};

const KIND_STYLES: Record<ToastKind, string> = {
  success: 'border-success/35',
  error: 'border-danger-line',
  info: 'border-accent/35',
};

let nextId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, message: string) => {
      const id = nextId++;
      // Keep at most four visible: older ones are noise during batch imports.
      setToasts((current) => [...current.slice(-3), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4500);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      push,
      notify: push,
      success: (message: string) => push('success', message),
      error: (message: string) => push('error', message),
      info: (message: string) => push('info', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div
          className="fixed bottom-4 right-4 z-100 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 no-print"
          role="region"
          aria-label="Notifications"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.kind === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex items-start gap-2.5 rounded-sm border bg-surface px-3 py-2.5 shadow-raised',
                'animate-[slideInRight_200ms_var(--ease-out)]',
                KIND_STYLES[toast.kind],
              )}
            >
              <span className="mt-0.5 shrink-0">{ICONS[toast.kind]}</span>
              <p className="flex-1 text-[12.5px] leading-snug text-ink">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded-xs p-0.5 text-dim hover:text-ink hover:bg-hover cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
