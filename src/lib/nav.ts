import { BUDGET_ENABLED } from './features';

export type NavIcon =
 | 'dashboard' | 'it' | 'box' | 'briefcase' | 'history' | 'registry'
 | 'wallet' | 'tasks' | 'people' | 'userPlus' | 'userMinus' | 'house'
 | 'file' | 'usersCog' | 'clock' | 'shield' | 'sliders' | 'cart'
 | 'plug' | 'draft' | 'user' | 'external' | 'book';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  roles: string[];
  perm?: string;
  company?: 'venezia' | 'vicenza' | 'rosa';
  external?: boolean;
  match?: string[];
  children?: NavItem[];
}
export interface NavGroup { title?: string; items: NavItem[]; }
const ALL = ['owner', 'superadmin', 'controller', 'admin', 'it', 'hr', 'parent', 'teachers.hvi', 'teachers.hro'];

export const NAV: NavGroup[] = [
  { items: [{ label: 'Dashboard', href: '/', icon: 'dashboard', roles: ALL }] },
  {
    title: 'Sezioni',
    items: [
      {
        label: 'Knowledge Base',
        href: '/knowledge-base',
        icon: 'book',
        roles: ['owner', 'superadmin', 'admin', 'it'],
      },
      {
        label: 'Documents',
        href: '/documents',
        icon: 'file',
        roles: ALL,
      },
      {
        label: 'IT', href: '/it', icon: 'it', roles: ['it', 'admin'], perm: 'it', company: 'venezia', match: ['/qr'],
        children: [
          { label: 'Dispositivi studenti', href: '/student-checkinout-hub', icon: 'box', roles: ['it', 'admin'], perm: 'it.checkin_student', match: ['/modulo-student'] },
          { label: 'Dispositivi dipendenti', href: '/employee-checkinout-hub', icon: 'briefcase', roles: ['it', 'admin'], perm: 'it.checkin_employee', match: ['/modulo-employee'] },
          { label: 'Bozze consegne', href: '/device-drafts', icon: 'draft', roles: ['it', 'admin'], perm: 'it.checkin_student' },
          { label: 'Storico assegnazioni', href: '/device-history', icon: 'history', roles: ['it', 'admin'], perm: 'it.history' },
          { label: 'Accessori smarriti', href: '/lost-accessories', icon: 'plug', roles: ['it', 'admin'], perm: 'it.lost_accessories' },
          { label: 'Registri risposte', href: '/it-registries-hub', icon: 'registry', roles: ['it', 'admin'], perm: 'it.registries' },
          { label: 'Task Manager', href: '/task-manager', icon: 'tasks', roles: ['admin'], perm: 'it.tasks' },
        ],
      },
      {
        label: 'HR', href: '/hr', icon: 'people', roles: ['hr', 'admin'], perm: 'hr', company: 'venezia', match: ['/employee-management-hub'],
        children: [
          { label: 'Onboarding', href: '/onboarding', icon: 'userPlus', roles: ['hr', 'admin'], perm: 'hr.onboarding' },
          { label: 'Offboarding', href: '/employee-management', icon: 'userMinus', roles: ['hr', 'admin'], perm: 'hr.offboarding' },
          { label: 'Registri', href: '/hr-registry-hub', icon: 'registry', roles: ['hr', 'admin'], perm: 'hr.registries' },
        ],
      },
      ...(BUDGET_ENABLED ? [{
        label: 'Budget', href: '/budget', icon: 'wallet' as const, roles: ALL,
        children: [
          { label: 'Overview', href: '/budget/overview', icon: 'wallet' as const, roles: ['owner', 'superadmin', 'controller'] },
          { label: 'Import', href: '/budget/import', icon: 'file' as const, roles: ['owner', 'superadmin', 'controller'] },
          { label: 'Suppliers', href: '/budget/suppliers', icon: 'briefcase' as const, roles: ['owner', 'superadmin', 'controller'] },
        ],
      }] : []),
    ],
  },
  {
    title: 'Amministrazione',
    items: [
      { label: 'Utenti e ruoli', href: '/user-management', icon: 'usersCog', roles: ['superadmin'], match: ['/backend'] },
      { label: 'Permessi ruoli', href: '/role-permissions', icon: 'sliders', roles: ['superadmin'] },
      { label: 'Registro attività', href: '/audit-log', icon: 'clock', roles: ['superadmin'] },
      { label: 'Sicurezza', href: '/security-settings', icon: 'shield', roles: ['superadmin'] },
    ],
  },
];

export interface Access {
  roles: string[];
  perms: string[] | null;
  hasBudgetAccess?: boolean;
}
export const isTop = (roles: string[]) => roles.includes('owner') || roles.includes('superadmin');
export const ADMIN_ONLY_PERMS = ['it.budget', 'vi.budget', 'ro.budget', 'it.tasks'];
export function canSee(mine: string[], allowed: string[]): boolean {
  if (isTop(mine)) return true;
  const superOnly = allowed.length > 0 && allowed.every((role) => role === 'superadmin' || role === 'owner');
  if (mine.includes('admin') && !superOnly) return true;
  return mine.some((role) => allowed.includes(role));
}
export function allows(access: Access, perm: string | undefined, roles: string[]): boolean {
  if (isTop(access.roles)) return true;
  if (perm && ADMIN_ONLY_PERMS.includes(perm)) return access.roles.includes('admin');
  if (perm && access.perms) return access.perms.includes(perm);
  return canSee(access.roles, roles);
}
export function navFor(
  access: Access,
  company?: string | null
): NavGroup[] {
  return NAV.map((group) => ({
    ...group,
    items: group.items
      .filter(
        (item) =>
          !company ||
          !item.company ||
          item.company === company
      )
      .map((item) => ({
        ...item,
        children: item.children?.filter((child) =>
          allows(access, child.perm, child.roles)
        ),
      }))
      .filter(
        (item) =>
          (item.href === '/budget' && access.hasBudgetAccess === true) ||
          allows(access, item.perm, item.roles) ||
          (item.children?.length ?? 0) > 0
      ),
  })).filter((group) => group.items.length);
}
export function isActive(item: NavItem, pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const paths = [item.href, ...(item.match ?? [])];
  if (item.href === '/') return clean === '/';
  return paths.some((path) => clean === path || clean.startsWith(path + '/'));
}
export function isSectionActive(item: NavItem, pathname: string): boolean {
  return isActive(item, pathname) || Boolean(item.children?.some((child) => isActive(child, pathname)));
}
