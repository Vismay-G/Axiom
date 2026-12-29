import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Home,
  LineChart,
  Newspaper,
  NotebookPen,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import type { AppTab, AssetWorkspace, ExperienceMode } from '../types/valuation';

export type NavModuleGroup = 'primary' | 'utility';

export type NavModuleDestination =
  | { kind: 'tab'; tab: AppTab; experienceMode?: ExperienceMode }
  | { kind: 'action'; action: 'settings' | 'alerts' | 'customize' | 'about' };

export interface NavVisibilityContext {
  activeWorkspace: AssetWorkspace;
  experienceMode: ExperienceMode;
}

export interface NavModuleConfig {
  id: string;
  label: string;
  tooltip: string;
  icon: LucideIcon;
  group: NavModuleGroup;
  destination: NavModuleDestination;
  badge?: string;
  isVisible?: (ctx: NavVisibilityContext) => boolean;
}

export const NAV_MODULES: readonly NavModuleConfig[] = [
  {
    id: 'home',
    label: 'Snapshot',
    tooltip: 'Home / Snapshot — Quick Research',
    icon: Home,
    group: 'primary',
    destination: { kind: 'tab', tab: 'dcf', experienceMode: 'snapshot' },
  },
  {
    id: 'terminal',
    label: 'Terminal',
    tooltip: 'Research Terminal — Valuation & Analysis',
    icon: LineChart,
    group: 'primary',
    destination: { kind: 'tab', tab: 'dcf', experienceMode: 'terminal' },
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    tooltip: 'Portfolio — Holdings, Analytics & Simulator',
    icon: BriefcaseBusiness,
    group: 'primary',
    destination: { kind: 'tab', tab: 'portfolio' },
  },
  {
    id: 'news',
    label: 'Ticker',
    tooltip: 'Ticker — Market Intelligence & News',
    icon: Newspaper,
    group: 'primary',
    destination: { kind: 'tab', tab: 'news' },
  },
  {
    id: 'calendar',
    label: 'Calendar',
    tooltip: 'Calendar — Events, Dividends & Income',
    icon: CalendarDays,
    group: 'primary',
    destination: { kind: 'tab', tab: 'calendar' },
  },
  {
    id: 'notes',
    label: 'Notes',
    tooltip: 'Notes — Personal Research Notebook',
    icon: NotebookPen,
    group: 'primary',
    destination: { kind: 'tab', tab: 'notes' },
  },
  {
    id: 'alerts',
    label: 'Alerts',
    tooltip: 'Alerts — Triggers & Notifications',
    icon: Bell,
    group: 'primary',
    destination: { kind: 'action', action: 'alerts' },
  },
  {
    id: 'settings',
    label: 'Settings',
    tooltip: 'Settings & Workspace Preferences',
    icon: Settings,
    group: 'utility',
    destination: { kind: 'tab', tab: 'settings' },
  },
];

export function getVisibleNavModules(
  ctx: NavVisibilityContext,
  group?: NavModuleGroup,
): NavModuleConfig[] {
  return NAV_MODULES.filter((mod) => {
    if (group && mod.group !== group) return false;
    return mod.isVisible ? mod.isVisible(ctx) : true;
  });
}
