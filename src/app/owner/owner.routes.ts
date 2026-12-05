import { Routes } from '@angular/router';
import { LayoutShell, NavItem } from '../shared/layout-shell';
import { adminGuard } from '../core/role.guard';

/**
 * Phone (khata style, user's choice): bottom bar = Home (overview) + Farmers + More.
 * Tablet / desktop: icon rail with everything except "More".
 */
export const OWNER_NAV: NavItem[] = [
  { path: '/owner/overview', icon: 'home', label: 'nav.home', exact: true, bottom: true },
  { path: '/owner/farmers', icon: 'groups', label: 'nav.farmers', bottom: true },
  { path: '/owner/spray/new', icon: 'add_circle', label: 'nav.addSpray', exact: true, only: 'wide' },
  { path: '/owner/payments', icon: 'payments', label: 'nav.payments', only: 'wide' },
  { path: '/owner/sprays', icon: 'water_drop', label: 'nav.sprays', only: 'wide' },
  { path: '/owner/drivers', icon: 'agriculture', label: 'nav.drivers', only: 'wide' },
  { path: '/owner/calculator', icon: 'calculate', label: 'nav.calculator', only: 'wide' },
  { path: '/owner/reports', icon: 'bar_chart', label: 'nav.reports', only: 'wide' },
  // Seasons screen hidden for now (feature not offered yet). A season is still auto-created in the background.
  // { path: '/owner/seasons', icon: 'event', label: 'nav.seasons' },
  { path: '/owner/settings', icon: 'settings', label: 'nav.settings', only: 'wide', admin: true },
  { path: '/owner/more', icon: 'more_horiz', label: 'nav.more', bottom: true, only: 'phone' },
];

export const OWNER_ROUTES: Routes = [
  {
    path: '',
    component: LayoutShell,
    data: { nav: OWNER_NAV },
    children: [
      // Home = the overview (dashboard) on every screen size.
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', loadComponent: () => import('./dashboard').then((m) => m.Dashboard) },
      { path: 'more', loadComponent: () => import('./more').then((m) => m.More) },
      { path: 'calculator', loadComponent: () => import('./calculator').then((m) => m.Calculator) },
      { path: 'farmers', loadComponent: () => import('./farmers').then((m) => m.Farmers) },
      { path: 'farmers/new', loadComponent: () => import('./farmer-new').then((m) => m.FarmerNew) },
      { path: 'farmers/:id', loadComponent: () => import('./farmer-detail').then((m) => m.FarmerDetail) },
      { path: 'spray/new', loadComponent: () => import('./spray-form').then((m) => m.SprayForm) },
      { path: 'spray/:id', loadComponent: () => import('./spray-form').then((m) => m.SprayForm) },
      { path: 'pay/new', loadComponent: () => import('./payment-page').then((m) => m.PaymentPage) },
      { path: 'pay/:id', loadComponent: () => import('./payment-page').then((m) => m.PaymentPage) },
      { path: 'sprays', loadComponent: () => import('./sprays').then((m) => m.Sprays) },
      { path: 'payments', loadComponent: () => import('./payments').then((m) => m.Payments) },
      { path: 'drivers', loadComponent: () => import('./drivers').then((m) => m.Drivers) },
      { path: 'drivers/:id', loadComponent: () => import('./driver-detail').then((m) => m.DriverDetail) },
      { path: 'reports', loadComponent: () => import('./reports').then((m) => m.Reports) },
      // Seasons screen hidden for now — uncomment to enable again.
      // { path: 'seasons', loadComponent: () => import('./seasons').then((m) => m.Seasons) },
      { path: 'settings', canMatch: [adminGuard], loadComponent: () => import('./settings').then((m) => m.Settings) },
    ],
  },
];
