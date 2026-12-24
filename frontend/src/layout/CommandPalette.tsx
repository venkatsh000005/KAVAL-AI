import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Mic, Moon, Search, Sun, Upload } from 'lucide-react';
import { cn } from '../utils/cn';
import { apiFetch } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { ComplaintSummary } from '../types';
import { ALL_DESTINATIONS } from './nav';
import { RefChip } from '../ui/Badge';

/**
 * Ctrl/Cmd+K command palette.
 *
 * Two jobs in one surface, because an officer reaching for the keyboard wants
 * either to jump somewhere or to pull up a case by reference. Destinations are
 * filtered from the same nav declaration the sidebar uses; case results come
 * from the live complaint register, never from a cached demo list.
 */

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenVoice: () => void;
}

interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  group: 'navigate' | 'recent' | 'actions';
  icon?: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, onOpenVoice }) => {
  const { t, locale } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [recent, setRecent] = useState<ComplaintSummary[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCursor(0);
    // Focus after the portal paints.
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());

    let cancelled = false;
    apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page=1&page_size=5')
      .then((data) => {
        if (!cancelled) setRecent(data.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setRecent([]);
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [open]);

  const go = useCallback(
    (path: string) => {
      onClose();
      navigate(path);
    },
    [navigate, onClose],
  );

  const actions = useMemo<PaletteAction[]>(() => {
    const navActions = ALL_DESTINATIONS.map((item) => ({
      id: `nav-${item.path}`,
      label: t(item.labelKey),
      hint: item.path,
      group: 'navigate' as const,
      icon: <item.icon className="size-3.5" aria-hidden />,
      run: () => go(item.path),
    }));

    const recentActions = recent.map((item) => ({
      id: `recent-${item.id}`,
      label: item.title,
      hint: item.complaint_ref,
      group: 'recent' as const,
      icon: <RefChip className="shrink-0">{item.complaint_ref}</RefChip>,
      run: () => go(`/complaints/${item.id}`),
    }));

    const quick: PaletteAction[] = [
      {
        id: 'action-new-complaint',
        label: t('nav.complaintNew'),
        group: 'actions',
        icon: <Upload className="size-3.5" aria-hidden />,
        run: () => go('/complaints/new'),
      },
      {
        id: 'action-theme',
        label: isDark ? t('shell.themeLight') : t('shell.themeDark'),
        group: 'actions',
        icon: isDark ? <Sun className="size-3.5" aria-hidden /> : <Moon className="size-3.5" aria-hidden />,
        run: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'action-voice',
        label: t('shell.voice'),
        group: 'actions',
        icon: <Mic className="size-3.5" aria-hidden />,
        run: () => {
          onClose();
          onOpenVoice();
        },
      },
    ];

    return [...recentActions, ...quick, ...navActions];
  }, [t, recent, go, isDark, toggleTheme, onClose, onOpenVoice]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      // Without a query, lead with recents and quick actions, then destinations.
      return actions.filter((action) => action.group !== 'navigate').concat(actions.filter((a) => a.group === 'navigate').slice(0, 6));
    }
    return actions.filter(
      (action) =>
        action.label.toLowerCase().includes(needle) ||
        action.hint?.toLowerCase().includes(needle),
    );
  }, [actions, query]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  const grouped = useMemo(() => {
    const order: PaletteAction['group'][] = ['recent', 'actions', 'navigate'];
    return order
      .map((group) => ({
        group,
        items: results.filter((action) => action.group === group),
      }))
      .filter((section) => section.items.length > 0);
  }, [results]);

  /* Flatten in render order so arrow keys move through what the eye sees. */
  const flat = useMemo(() => grouped.flatMap((section) => section.items), [grouped]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((current) => (flat.length ? (current + 1) % flat.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((current) => (flat.length ? (current - 1 + flat.length) % flat.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      flat[cursor]?.run();
    }
  };

  if (!open) return null;

  const groupLabel: Record<PaletteAction['group'], string> = {
    recent: t('palette.recent'),
    actions: t('palette.actions'),
    navigate: t('palette.navigate'),
  };

  return createPortal(
    <div className="fixed inset-0 z-80 flex items-start justify-center p-4 pt-[10vh]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs animate-[fadeIn_150ms_ease-out]" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('shell.commandPalette')}
        onKeyDown={onKeyDown}
        className="relative w-full max-w-xl overflow-hidden rounded-md border border-line bg-surface shadow-float animate-[slideUp_200ms_var(--ease-out)]"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-3">
          <Search className="size-4 shrink-0 text-dim" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.placeholder')}
            className="h-12 flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-dim outline-none"
          />
          <kbd className="rounded-xs border border-line bg-inset px-1.5 py-0.5 font-mono text-[9.5px] text-dim">ESC</kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {flat.length === 0 && <p className="px-3 py-8 text-center text-[12.5px] text-secondary">{t('palette.empty')}</p>}

          {grouped.map((section) => (
            <div key={section.group} className="mb-1.5 last:mb-0">
              <p className="px-2 py-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-dim font-mono">
                {groupLabel[section.group]}
              </p>
              <ul>
                {section.items.map((action) => {
                  const index = flat.indexOf(action);
                  const active = index === cursor;
                  return (
                    <li key={action.id}>
                      <button
                        type="button"
                        onMouseEnter={() => setCursor(index)}
                        onClick={action.run}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left transition-colors cursor-pointer',
                          active ? 'bg-selected' : 'hover:bg-hover',
                        )}
                      >
                        <span className={cn('shrink-0', active ? 'text-gold' : 'text-dim')}>{action.icon}</span>
                        <span className={cn('min-w-0 flex-1 truncate text-[12.5px]', active ? 'font-medium text-ink' : 'text-secondary')}>
                          {action.label}
                        </span>
                        {action.hint && (
                          <span className="shrink-0 font-mono text-[10px] text-dim">{action.hint}</span>
                        )}
                        {active && <CornerDownLeft className="size-3 shrink-0 text-dim" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 border-t border-line bg-elevated px-3 py-1.5 text-[10px] text-dim">
          <span className="flex items-center gap-1">
            <kbd className="rounded-xs border border-line bg-surface px-1 font-mono">↑</kbd>
            <kbd className="rounded-xs border border-line bg-surface px-1 font-mono">↓</kbd>
            <span className="ml-0.5">{locale === 'ta' ? 'நகர' : 'move'}</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded-xs border border-line bg-surface px-1 font-mono">↵</kbd>
            <span className="ml-0.5">{locale === 'ta' ? 'திற' : 'open'}</span>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
