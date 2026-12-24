import { useAlertNotice } from '../AlertPreferences';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Accessibility,
  BellRing,
  ChevronRight,
  Command,
  Cpu,
  LogOut,
  Menu,
  Mic,
  Moon,
  Search,
  Sun,
  UserCircle,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { apiFetch } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../auth/AuthContext';
import { AIHealth } from '../types';
import { IconButton } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { useDismiss } from '../utils/useDismiss';
import { formatRelative, humanise } from '../utils/format';
import { findNavItem } from './nav';

interface AlertItem {
  id: number;
  alert_type: string;
  title: string;
  message: string;
  severity: string;
  complaint_id: number | null;
  read: boolean;
  created_at: string | null;
}

interface TopbarProps {
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  onOpenVoice: () => void;
}

/* ---------------------------------------------------------------------------
   Breadcrumbs — derived from the pathname so they stay correct after a
   refresh or a pasted deep link, without each page having to declare them.
   ------------------------------------------------------------------------ */

function useBreadcrumbs() {
  const { t } = useI18n();
  const { pathname } = useLocation();

  return useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    if (!segments.length) return [{ label: t('nav.commandCenter'), to: '/' }];

    const navItem = findNavItem(pathname);
    if (navItem && navItem.path === pathname) {
      return [{ label: t(navItem.labelKey), to: navItem.path }];
    }

    // Nested workspace routes: keep the parent register as the first crumb.
    const [root, ...rest] = segments;
    const rootMap: Record<string, { label: string; to: string }> = {
      complaints: { label: t('nav.complaints'), to: '/complaints' },
      reports: { label: t('nav.reports'), to: '/reports' },
      settings: { label: t('nav.systemSettings'), to: '/settings/system' },
    };

    const trail = [rootMap[root] ?? { label: humanise(root), to: `/${root}` }];

    if (root === 'complaints' && rest[0]) {
      const leaf =
        rest[0] === 'new'
          ? { label: t('nav.complaintNew'), to: '/complaints/new' }
          : rest[0] === 'import'
            ? { label: t('nav.batchImport'), to: '/complaints/import' }
            : { label: `#${rest[0]}`, to: `/complaints/${rest[0]}` };
      trail.push(leaf);
    } else if (root === 'reports' && rest[0] === 'verify') {
      trail.push({ label: t('nav.reportVerify'), to: '/reports/verify' });
    } else if (root === 'settings' && rest[0]) {
      trail.push({
        label: rest[0] === 'ai' ? t('nav.aiSettings') : t('nav.systemSettings'),
        to: `/settings/${rest[0]}`,
      });
    } else if (rest[0]) {
      trail.push({ label: humanise(rest[0]), to: `/${root}/${rest[0]}` });
    }

    return trail;
  }, [pathname, t]);
}

const SEVERITY_TONE: Record<string, 'danger' | 'warning' | 'info' | 'neutral'> = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

export const Topbar: React.FC<TopbarProps> = ({ onOpenSearch, onOpenMobileMenu, onOpenVoice }) => {
  const { t, locale, setLocale, isTamil } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const breadcrumbs = useBreadcrumbs();

  const [aiHealth, setAiHealth] = useState<AIHealth | null>(null);
  useAlertNotice();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  useDismiss(notifRef, () => setNotifOpen(false), notifOpen);
  useDismiss(userRef, () => setUserOpen(false), userOpen);

  /* AI connection status — the shell must always tell the officer whether the
     local model is actually answering, because it changes how findings read. */
  const loadAiHealth = useCallback(async () => {
    try {
      setAiHealth(await apiFetch<AIHealth>('/api/ai/health'));
    } catch {
      setAiHealth({ status: 'offline', url: '', configured_model: 'unknown', model_available: false, installed_models: [], error: 'unreachable' });
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: AlertItem[] }>('/api/advanced/alerts');
      setAlerts(data.items ?? []);
      window.dispatchEvent(new CustomEvent('kaval-alert-data', {
        detail: data.items ?? []
      }));
    } catch {
      // Alerts failing must not break the shell.
    }
  }, []);

  useEffect(() => {
    loadAiHealth();
    loadAlerts();
    const aiTimer = window.setInterval(loadAiHealth, 60_000);
    // KAVAL ALERT SYNC V2
    const refreshAlerts = () => {
      if (!document.hidden && navigator.onLine) {
        void loadAlerts();
      }
    };

    const alertTimer = window.setInterval(refreshAlerts, 5000);

    window.addEventListener('online', refreshAlerts);
    window.addEventListener('kaval-refresh-alerts', refreshAlerts);
    document.addEventListener('visibilitychange', refreshAlerts);
    return () => {
      window.clearInterval(aiTimer);
      window.clearInterval(alertTimer);
      window.removeEventListener('online', refreshAlerts);
      window.removeEventListener('kaval-refresh-alerts', refreshAlerts);
      document.removeEventListener('visibilitychange', refreshAlerts);
    };
  }, [loadAiHealth, loadAlerts]);

  const unread = alerts.filter((alert) => !alert.read);

  const markRead = async (id: number) => {
    try {
      await apiFetch(`/api/advanced/alerts/${id}/read`, { method: 'POST' });
      setAlerts((current) => current.map((alert) => (alert.id === id ? { ...alert, read: true } : alert)));
    } catch {
      // Leaving it unread is the honest outcome if the call fails.
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const aiOnline = aiHealth?.status === 'online';

  return (
    <header
      className="sticky top-0 z-30 flex h-(--topbar-height) shrink-0 items-center gap-2 border-b border-line bg-topbar px-3 lg:px-4 no-print"
    >
      <IconButton label={t('shell.openMenu')} onClick={onOpenMobileMenu} className="lg:hidden">
        <Menu className="size-4.5" />
      </IconButton>

      {/* Breadcrumb */}
      <nav aria-label={t('a11y.breadcrumb')} className="flex min-w-0 items-center gap-1">
        {breadcrumbs.map((crumb, index) => {
          const isLast = index === breadcrumbs.length - 1;
          return (
            <span key={crumb.to} className="flex min-w-0 items-center gap-1">
              {index > 0 && <ChevronRight className="size-3 shrink-0 text-dim" aria-hidden />}
              {isLast ? (
                <span className="truncate text-[13px] font-semibold text-ink font-display" aria-current="page">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.to}
                  className="truncate text-[12.5px] font-medium text-secondary transition-colors hover:text-ink"
                >
                  {crumb.label}
                </Link>
              )}
            </span>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-1">
        {/* Global intelligence search → command palette */}
        <button
          type="button"
          onClick={onOpenSearch}
          className={cn(
            'hidden md:flex h-8 items-center gap-2 rounded-sm border border-line bg-inset px-2.5 text-left',
            'text-[12px] text-dim transition-colors hover:border-line-strong hover:text-secondary cursor-pointer',
            'w-44 xl:w-64',
          )}
        >
          <Search className="size-3.5 shrink-0" aria-hidden />
          <span className="flex-1 truncate">{t('shell.searchShort')}</span>
          <kbd className="flex items-center gap-0.5 rounded-xs border border-line bg-surface px-1 py-0.5 font-mono text-[9.5px] text-dim">
            <Command className="size-2.5" aria-hidden />K
          </kbd>
        </button>

        <IconButton label={t('shell.searchShort')} onClick={onOpenSearch} className="md:hidden">
          <Search className="size-4" />
        </IconButton>

        {/* AI connection status */}
        <div
          className={cn(
            'hidden lg:flex items-center gap-1.5 rounded-sm border px-2 py-1',
            aiOnline ? 'border-success/30 bg-success-wash' : 'border-warning/30 bg-warning-wash',
          )}
          title={
            aiOnline
              ? `${aiHealth?.configured_model ?? 'local model'} · ${aiHealth?.url ?? ''}`
              : t('shell.aiOfflineDetail')
          }
        >
          <span className={cn('size-1.5 rounded-full', aiOnline ? 'bg-success' : 'bg-warning')} aria-hidden />
          <Cpu className={cn('size-3.5', aiOnline ? 'text-success' : 'text-warning')} aria-hidden />
          <span className={cn('font-mono text-[10px] font-medium uppercase tracking-wider', aiOnline ? 'text-success' : 'text-warning')}>
            {aiOnline ? t('shell.aiOnline') : t('shell.aiOffline')}
          </span>
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <IconButton
            label={t('shell.notifications')}
            onClick={() => setNotifOpen((open) => !open)}
            aria-expanded={notifOpen}
            aria-haspopup="dialog"
            className={cn(unread.length > 0 && 'text-ink')}
          >
            <BellRing className="size-4" />
            {unread.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 font-mono text-[9px] font-bold text-white">
                {unread.length > 99 ? '99+' : unread.length}
              </span>
            )}
          </IconButton>

          {notifOpen && (
            <div
              role="dialog"
              aria-label={t('shell.notifications')}
              className="absolute right-0 top-full mt-2 w-[min(360px,calc(100vw-1.5rem))] overflow-hidden rounded-md border border-line bg-surface shadow-float animate-[slideUp_150ms_var(--ease-out)]"
            >
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <p className="text-[12px] font-semibold text-ink">{t('shell.notifications')}</p>
                {unread.length > 0 && <Badge tone="danger">{unread.length}</Badge>}
              </div>

              <div className="max-h-80 overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[12px] text-secondary">{t('shell.noNotifications')}</p>
                ) : (
                  <ul className="divide-y divide-[var(--line)]">
                    {alerts.slice(0, 8).map((alert) => (
                      <li key={alert.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (!alert.read) markRead(alert.id);
                            if (alert.complaint_id) navigate(`/complaints/${alert.complaint_id}`);
                            setNotifOpen(false);
                          }}
                          className={cn(
                            'flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-hover cursor-pointer',
                            !alert.read && 'bg-accent-wash/40',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-1.5 size-1.5 shrink-0 rounded-full',
                              alert.read ? 'bg-[var(--line-strong)]' : 'bg-accent',
                            )}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[12px] font-medium text-ink">{alert.title}</span>
                              <Badge tone={SEVERITY_TONE[alert.severity?.toLowerCase()] ?? 'neutral'}>
                                {alert.severity}
                              </Badge>
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-secondary">
                              {alert.message}
                            </span>
                            <span className="mt-1 block font-mono text-[10px] text-dim">
                              {formatRelative(alert.created_at)}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Link
                to="/alerts"
                onClick={() => setNotifOpen(false)}
                className="block border-t border-line bg-elevated px-3 py-2 text-center text-[11.5px] font-medium text-accent transition-colors hover:bg-hover"
              >
                {t('shell.viewAllAlerts')}
              </Link>
            </div>
          )}
        </div>

        {/* Language */}
        <div
          className="flex items-center rounded-sm border border-line p-0.5"
          role="group"
          aria-label={t('a11y.languageSwitch')}
        >
          {(['en', 'ta'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLocale(code)}
              aria-pressed={locale === code}
              className={cn(
                'rounded-xs px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer',
                code === 'ta' && 'font-tamil',
                locale === code ? 'bg-selected text-ink' : 'text-dim hover:text-secondary',
              )}
            >
              {code === 'en' ? 'EN' : 'த'}
            </button>
          ))}
        </div>

        <IconButton label={isDark ? t('shell.themeLight') : t('shell.themeDark')} onClick={toggleTheme}>
          {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </IconButton>

        <IconButton label={t('shell.voice')} onClick={onOpenVoice}>
          <Mic className="size-4" />
        </IconButton>

        {/* Officer menu */}
        <div className="relative" ref={userRef}>
          <button
            type="button"
            onClick={() => setUserOpen((open) => !open)}
            aria-expanded={userOpen}
            aria-haspopup="menu"
            aria-label={`${t('shell.you')} ${user?.full_name ?? ''}`}
            className="ml-0.5 flex items-center gap-2 rounded-sm border border-line py-0.5 pl-0.5 pr-1.5 transition-colors hover:border-line-strong hover:bg-hover cursor-pointer"
          >
            <span className="grid size-6.5 place-items-center rounded-xs bg-gold-wash font-display text-[10px] font-bold text-gold">
              {(user?.full_name || user?.username || '?').slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden max-w-24 truncate text-[11.5px] font-medium text-ink sm:block lg:max-w-32">
              {user?.full_name}
            </span>
          </button>

          {userOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-md border border-line bg-surface shadow-float animate-[slideUp_150ms_var(--ease-out)]"
            >
              <div className="border-b border-line px-3 py-2.5">
                <p className="truncate text-[12.5px] font-semibold text-ink">{user?.full_name}</p>
                <p className="mt-0.5 truncate text-[11px] text-secondary">{humanise(user?.role)}</p>
                {user?.must_change_password && (
                  <p className="mt-1.5 text-[10.5px] text-warning">Password change required</p>
                )}
              </div>
              <div className="p-1">
                {[
                  { to: '/profile', label: t('nav.profile'), icon: UserCircle },
                  { to: '/settings/accessibility', label: t('nav.accessibility'), icon: Accessibility },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      onClick={() => setUserOpen(false)}
                      className="flex items-center gap-2 rounded-xs px-2 py-1.5 text-[12px] text-secondary transition-colors hover:bg-hover hover:text-ink"
                    >
                      <Icon className="size-3.5" aria-hidden />
                      {item.label}
                    </Link>
                  );
                })}
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[12px] text-secondary transition-colors hover:bg-danger-wash hover:text-danger-text cursor-pointer"
                >
                  <LogOut className="size-3.5" aria-hidden />
                  {t('nav.signOut')}
                </button>
              </div>
              <p className="border-t border-line px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-wider text-dim">
                {isTamil ? 'தமிழ்' : 'English'} · {user?.username}
              </p>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
