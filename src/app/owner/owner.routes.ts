import { Routes } from '@angular/router';
import { LayoutShell, NavItem } from '../shared/layout-shell';

/** Phone bottom bar: Home, Farmers, Add Spray, Payments, More (rest). */
export const OWNER_NAV: NavItem[] = [
  { path: '/owner', icon: 'home', label: 'nav.home', bottom: true, exact: true },
  { path: '/owner/farmers', icon: 'groups', label: 'nav.farmers', bottom: true },
  { path: '/owner/spray/new', icon: 'add_circle', label: 'nav.addSpray', bottom: true, exact: true },
  { path: '/owner/payments', icon: 'payments', label: 'nav.payments', bottom: true },
  { path: '/owner/sprays', icon: 'water_drop', label: 'nav.sprays' },
  { path: '/owner/drivers', icon: 'agriculture', label: 'nav.drivers' },
  { path: '/owner/calculator', icon: 'calculate', label: 'nav.calculator' },
  { path: '/owner/reports', icon: 'bar_chart', label: 'nav.reports' },
  // Seasons screen hidden for now (feature not offered yet). A season is still auto-created in the background.
  // { path: '/owner/seasons', icon: 'event', label: 'nav.seasons' },
  { path: '/owner/settings', icon: 'settings', label: 'nav.settings' },
];

export const OWNER_ROUTES: Routes = [
  {
    path: '',
    component: LayoutShell,
    data: { nav: OWNER_NAV },
    children: [
      { path: '', loadComponent: () => import('./dashboard').then((m) => m.Dashboard) },
      { path: 'calculator', loadComponent: () => import('./calculator').then((m) => m.Calculator) },
      { path: 'farmers', loadComponent: () => import('./farmers').then((m) => m.Farmers) },
      { path: 'farmers/new', loadComponent: () => import('./farmer-new').then((m) => m.FarmerNew) },
      { path: 'farmers/:id', loadComponent: () => import('./farmer-detail').then((m) => m.FarmerDetail) },
      { path: 'spray/new', loadComponent: () => import('./spray-form').then((m) => m.SprayForm) },
      { path: 'spray/:id', loadComponent: () => import('./spray-form').then((m) => m.SprayForm) },
      { path: 'sprays', loadComponent: () => import('./sprays').then((m) => m.Sprays) },
      { path: 'payments', loadComponent: () => import('./payments').then((m) => m.Payments) },
      { path: 'drivers', loadComponent: () => import('./drivers').then((m) => m.Drivers) },
      { path: 'drivers/:id', loadComponent: () => import('./driver-detail').then((m) => m.DriverDetail) },
      { path: 'reports', loadComponent: () => import('./reports').then((m) => m.Reports) },
      // Seasons screen hidden for now — uncomment to enable again.
      // { path: 'seasons', loadComponent: () => import('./seasons').then((m) => m.Seasons) },
      { path: 'settings', loadComponent: () => import('./settings').then((m) => m.Settings) },
    ],
  },
];
