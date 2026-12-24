import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { cn } from '../utils/cn';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { IconButton } from '../ui/Button';
import { matchesPattern, NAV_GROUPS, isDestinationVisible } from './nav';
import { humanise } from '../utils/format';

/**
 * Primary navigation.
 *
 * 26 workspaces do not fit in a flat list without becoming a scroll of
 * undifferentiated links, so the rail is organised into six operational
 * sections. Sections collapse, remember their state, and the section holding
 * the active route always opens. On a narrow viewport the same component
 * becomes a drawer over a scrim.
 */

const GROUP_STATE_KEY = 'kaval.nav.groups';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function readGroupState(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(GROUP_STATE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // Corrupt state simply reopens every section.
  }
  return {};
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed: saved, onToggleCollapsed, mobileOpen, onCloseMobile }) => {
  const collapsed = saved && !mobileOpen;
  const { t } = useI18n();
  const { user, isAdmin, canWrite, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(readGroupState);

  const activeGroupId = useMemo(() => {
    const group = NAV_GROUPS.find((candidate) =>
      candidate.items.some(
        (item) => item.path === location.pathname || item.matches?.some((pattern) => matchesPattern(pattern, location.pathname)),
      ),
    );
    return group?.id;
  }, [location.pathname]);

  /* Opening the rail on a deep link should reveal where you are. */
  useEffect(() => {
    if (activeGroupId) {
      setOpenGroups((current) => (current[activeGroupId] === false ? { ...current, [activeGroupId]: true } : current));
    }
  }, [activeGroupId]);

  const toggleGroup = (id: string) => {
    setOpenGroups((current) => {
      const next = { ...current, [id]: current[id] === false };
      try {
        window.localStorage.setItem(GROUP_STATE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const initials = (user?.full_name || user?.username || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <>
      {/* Scrim for the mobile drawer */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/60 backdrop-blur-xs transition-opacity duration-200 lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onCloseMobile}
        aria-hidden
      />

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line [background-image:var(--gradient-sidebar)]',
          'transition-[width,transform] duration-200 [transition-timing-function:var(--ease-out)]',
          'lg:static lg:z-auto lg:translate-x-0',
          collapsed ? 'lg:w-(--sidebar-width-collapsed)' : 'lg:w-(--sidebar-width)',
          'w-(--sidebar-width)',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="KAVAL AI navigation"
      >
        {/* Brand plate */}
        <div className={cn('flex h-(--topbar-height) shrink-0 items-center gap-2.5 border-b border-line px-3', collapsed && 'lg:h-auto lg:flex-col lg:gap-1 lg:py-2 lg:px-0')}>
          <Link to="/" className="flex min-w-0 items-center gap-2.5" onClick={onCloseMobile}>
            <img
              src="/brand/kaval-icon.png"
              alt="KAVAL AI emblem"
              width={30}
              height={30}
              className="size-7.5 shrink-0 rounded-xs object-contain"
            />
            <span className={cn('min-w-0 leading-none', collapsed && 'lg:hidden')}>
              <span className="block font-display text-[15px] font-bold tracking-[0.06em] text-ink">
                KAVAL <span className="text-gold">AI</span>
              </span>
              <span className="mt-1 block truncate font-tamil text-[10px] text-dim">காவல் அறிவுத்திறன்</span>
            </span>
          </Link>

          <div className={cn('ml-auto flex items-center gap-0.5', collapsed && 'lg:ml-0')}>
            <IconButton label={t('shell.closeMenu')} size="sm" onClick={onCloseMobile} className="lg:hidden">
              <X className="size-4" />
            </IconButton>
            <IconButton
              label={collapsed ? t('shell.expand') : t('shell.collapse')}
              size="sm"
              onClick={onToggleCollapsed}
              className="hidden lg:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </IconButton>
          </div>
        </div>

        {/* Sections */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3 kaval-menu-scroll min-h-0" aria-label="Workspaces">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter((item) => isDestinationVisible(item, { isAdmin, canWrite }));
            if (!items.length) return null;

            const isOpen = collapsed || openGroups[group.id] !== false;

            return (
              <div key={group.id} className="mb-1 last:mb-0">
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isOpen}
                    className="group flex w-full items-center gap-1.5 rounded-xs px-2 py-1.5 text-left cursor-pointer hover:bg-hover"
                  >
                    <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-dim font-mono">
                      {t(group.labelKey)}
                    </span>
                    <ChevronDown
                      className={cn('ml-auto size-3 text-dim transition-transform duration-150', !isOpen && '-rotate-90')}
                      aria-hidden
                    />
                  </button>
                ) : (
                  <div className="mx-2 my-2 h-px bg-[var(--line)]" aria-hidden />
                )}

                {isOpen && (
                  <ul className="space-y-0.5">
                    {items.map((item) => {
                      const active =
                        item.path === location.pathname ||
                        item.matches?.some((pattern) => matchesPattern(pattern, location.pathname));
                      const Icon = item.icon;

                      return (
                        <li key={item.path}>
                          <Link
                            to={item.path}
                            onClick={onCloseMobile}
                            title={collapsed ? t(item.labelKey) : undefined}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'group relative flex items-center gap-2.5 rounded-sm py-1.75 pl-2.5 pr-2',
                              'text-[12.5px] transition-colors duration-150',
                              collapsed && 'lg:justify-center lg:px-0',
                              active
                                ? 'bg-selected font-semibold text-ink'
                                : 'font-medium text-secondary hover:bg-hover hover:text-ink',
                            )}
                          >
                            {/* Active marker: gold rule on the reading edge */}
                            <span
                              className={cn(
                                'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full transition-opacity',
                                active ? 'bg-gold opacity-100' : 'opacity-0',
                              )}
                              aria-hidden
                            />
                            <Icon
                              className={cn('size-4 shrink-0 transition-colors', active ? 'text-gold' : 'text-dim group-hover:text-secondary')}
                              aria-hidden
                            />
                            <span className={cn('truncate', collapsed && 'lg:hidden')}>{t(item.labelKey)}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        {/* Officer */}
        <div className={cn('shrink-0 border-t border-line p-2', collapsed && 'lg:px-1.5')}>
          <div className={cn('flex items-center gap-2.5 rounded-sm p-1.5', collapsed && 'lg:justify-center')}>
            <span className="grid size-8 shrink-0 place-items-center rounded-xs border border-gold/40 bg-gold-wash font-display text-[11px] font-bold text-gold">
              <img src="/brand/kaval-icon.png" alt="" title={initials} className="size-full object-contain" />
            </span>
            <div className={cn('min-w-0 flex-1 leading-tight', collapsed && 'lg:hidden')}>
              <p className="truncate text-[12px] font-semibold text-ink">{user?.full_name || user?.username}</p>
              <p className="truncate text-[10px] text-dim">{humanise(user?.role)}</p>
            </div>
            <IconButton
              label={t('nav.signOut')}
              size="sm"
              onClick={handleSignOut}
              className={cn('shrink-0 hover:text-danger-text', collapsed && 'lg:hidden')}
            >
              <LogOut className="size-3.5" />
            </IconButton>
          </div>

          {collapsed && (
            <div className="mt-1 hidden lg:flex justify-center">
              <IconButton label={t('nav.signOut')} size="sm" onClick={handleSignOut} className="hover:text-danger-text">
                <LogOut className="size-3.5" />
              </IconButton>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
