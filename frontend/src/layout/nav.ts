import {
  Activity,
  BadgeCheck,
  BellRing,
  ClipboardCheck,
  CreditCard,
  Cpu,
  FileBarChart2,
  FilePlus2,
  FileText,
  FolderLock,
  GitBranch,
  History,
  LayoutDashboard,
  Link2,
  Map,
  Mic,
  Network,
  Route,
  ScanLine,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
  UserCircle,
  Users,
  Accessibility,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TranslationKey } from '../i18n/dictionary';

/**
 * Navigation model.
 *
 * One declaration drives the sidebar, the breadcrumb trail, the Ctrl/Cmd+K
 * palette and the document title, so a new workspace only has to be described
 * once. The two flags mirror the permission matrix the FastAPI routers already
 * enforce: `adminOnly` for audit, user and configuration routes, `writeOnly` for
 * the routes an analyst cannot use.
 */

export interface NavItem {
  /** Route path, used as the canonical key. */
  path: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  adminOnly?: boolean;
  writeOnly?: boolean;
  /** Extra pathname matches that should light this item up (nested routes). */
  matches?: string[];
  /** Shorter label used inside the collapsed rail. */
  railLabel?: string;
}

export interface NavGroup {
  id: string;
  labelKey: TranslationKey;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'operations',
    labelKey: 'group.operations',
    items: [
      { path: '/', labelKey: 'nav.commandCenter', icon: LayoutDashboard },
      { path: '/complaints', labelKey: 'nav.complaints', icon: FileText, matches: ['/complaints/:id'] },
      { path: '/complaints/new', labelKey: 'nav.complaintNew', icon: FilePlus2, writeOnly: true },
      { path: '/complaints/import', labelKey: 'nav.batchImport', icon: Upload, writeOnly: true },
    ],
  },
  {
    id: 'intelligence',
    labelKey: 'group.intelligence',
    items: [
      { path: '/copilot', labelKey: 'nav.aiCopilot', icon: Cpu },
      { path: '/pipeline', labelKey: 'nav.aiPipeline', icon: GitBranch },
      { path: '/search', labelKey: 'nav.semanticSearch', icon: Search },
      { path: '/campaigns', labelKey: 'nav.campaigns', icon: Network },
      { path: '/timeline', labelKey: 'nav.timeline', icon: Route },
    ],
  },
  {
    id: 'investigation',
    labelKey: 'group.investigation',
    items: [
      { path: '/review', labelKey: 'nav.reviewQueue', icon: ClipboardCheck },
      { path: '/evidence', labelKey: 'nav.evidence', icon: FolderLock },
      { path: '/indicators', labelKey: 'nav.indicators', icon: Link2 },
      { path: '/ocr', labelKey: 'nav.ocr', icon: ScanLine },
      { path: '/graph', labelKey: 'nav.graph', icon: Activity },
      { path: '/risk', labelKey: 'nav.risk', icon: ShieldAlert },
    ],
  },
  {
    id: 'threat',
    labelKey: 'group.analysis',
    items: [
      { path: '/phishing', labelKey: 'nav.phishing', icon: ShieldAlert },
      { path: '/payments', labelKey: 'nav.payment', icon: CreditCard },
      { path: '/heatmap', labelKey: 'nav.heatmap', icon: Map },
      { path: '/alerts', labelKey: 'nav.alerts', icon: BellRing },
    ],
  },
  {
    id: 'records',
    labelKey: 'group.records',
    items: [
      { path: '/reports', labelKey: 'nav.reports', icon: FileBarChart2 },
      { path: '/reports/verify', labelKey: 'nav.reportVerify', icon: BadgeCheck },
      { path: '/audit', labelKey: 'nav.auditLogs', icon: History, adminOnly: true },
    ],
  },
  {
    id: 'administration',
    labelKey: 'group.administration',
    items: [
      { path: '/users', labelKey: 'nav.users', icon: Users, adminOnly: true },
      { path: '/settings/ai', labelKey: 'nav.aiSettings', icon: SlidersHorizontal, adminOnly: true },
      { path: '/settings/system', labelKey: 'nav.systemSettings', icon: Settings, adminOnly: true },
      { path: '/profile', labelKey: 'nav.profile', icon: UserCircle },
      { path: '/settings/accessibility', labelKey: 'nav.accessibility', icon: Accessibility },
    ],
  },
];

/** Workspaces reachable from the palette but not pinned in the sidebar. */
export const OFF_NAV_ROUTES: { path: string; labelKey: TranslationKey; icon: LucideIcon }[] = [
  { path: '/voice', labelKey: 'nav.voice', icon: Mic },
  { path: '/states', labelKey: 'state.loadingTitle', icon: ScrollText },
];

/** Every navigable destination, flattened — used by the command palette. */
export const ALL_DESTINATIONS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.id })),
);

export function findNavItem(pathname: string): NavItem | undefined {
  const exact = ALL_DESTINATIONS.find((item) => item.path === pathname);
  if (exact) return exact;
  return ALL_DESTINATIONS.find((item) => item.matches?.some((pattern) => matchesPattern(pattern, pathname)));
}

/** Matches `/complaints/:id` against `/complaints/42`. */
export function matchesPattern(pattern: string, pathname: string): boolean {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index]);
}

export function isDestinationVisible(item: NavItem, opts: { isAdmin: boolean; canWrite: boolean }): boolean {
  if (item.adminOnly && !opts.isAdmin) return false;
  if (item.writeOnly && !opts.canWrite) return false;
  return true;
}
