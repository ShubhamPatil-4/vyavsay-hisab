import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { AuthService, homeFor } from './auth.service';
import { UsersService } from './users.service';
import { Role } from './models';

/** Allows the route only for the given role; anyone else is sent to their own home (or /login). */
export function roleGuard(role: Role): CanMatchFn & CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const p = await auth.waitForProfile();
    if (!auth.user() || !p || !p.active) return router.parseUrl('/login');
    return p.role === role ? true : router.parseUrl(homeFor(p.role));
  };
}

/** For /login and '': signed-in users go straight to their home. */
export const redirectSignedIn: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const p = await auth.waitForProfile();
  return p?.active ? router.parseUrl(homeFor(p.role)) : true;
};

/** Admin-only pages (Settings): everyone else goes back to Home. */
export const adminGuard: CanMatchFn & CanActivateFn = async () => {
  const users = inject(UsersService);
  const router = inject(Router);
  return (await users.loadAdmin()) ? true : router.parseUrl('/owner');
};
