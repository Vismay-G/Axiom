import { BriefcaseBusiness, Calculator, CalendarDays, Newspaper, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import type { AppTab, AssetWorkspace, ExperienceMode } from '../types/valuation';

export type NavModuleGroup = 'primary' | 'utility';

export type NavModuleDestination =
  | { kind: 'tab'; tab: AppTab }
  | { kind: 'action'; action: 'settings' };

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

/**
 * Central configuration-driven registry for top-level AXIOM navigation modules.
 * Future standalone modules (such as Chavani) can be registered here without
 * rewriting the sidebar, mobile drawer, or header toggle layout.
 */
export const NAV_MODULES: readonly NavModuleConfig[] = [
  {
    id: 'valuation',
    label: 'Valuation',
    tooltip: 'Valuation & Research',
    icon: Calculator,
    group: 'primary',
    destination: { kind: 'tab', tab: 'dcf' },
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    tooltip: 'Portfolio & investment tracking',
    icon: BriefcaseBusiness,
    group: 'primary',
    destination: { kind: 'tab', tab: 'portfolio' },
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
    id: 'news',
    label: 'Ticker',
    tooltip: 'Ticker — Market Intelligence & News',
    icon: Newspaper,
    group: 'primary',
    destination: { kind: 'tab', tab: 'news' },
  },
  {
    id: 'settings',
    label: 'Settings',
    tooltip: 'Model & Display Settings',
    icon: SlidersHorizontal,
    group: 'utility',
    destination: { kind: 'action', action: 'settings' },
  },
];

export function getVisibleNavModules(
  ctx: NavVisibilityContext,
  group?: NavModuleGroup
): NavModuleConfig[] {
  return NAV_MODULES.filter((mod) => {
    if (group && mod.group !== group) return false;
    return mod.isVisible ? mod.isVisible(ctx) : true;
  });
}
