import { Routes } from '@angular/router';
import { redirectSignedIn, roleGuard } from './core/role.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [redirectSignedIn], loadComponent: () => import('./auth/login').then((m) => m.Login) },
  { path: 'login', canActivate: [redirectSignedIn], loadComponent: () => import('./auth/login').then((m) => m.Login) },
  { path: 'setup', loadComponent: () => import('./auth/setup').then((m) => m.Setup) },
  { path: 'owner', canMatch: [roleGuard('owner')], loadChildren: () => import('./owner/owner.routes').then((m) => m.OWNER_ROUTES) },
  { path: '**', redirectTo: '' },
];
