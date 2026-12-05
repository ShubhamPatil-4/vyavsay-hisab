import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth, signOut } from 'firebase/auth';
import { environment } from '../../environments/environment';
import { AuthService, usernameToEmail } from './auth.service';
import { DbService, orderBy } from './db.service';
import { EMULATOR_HOST } from './firebase.config';
import { Doc, UserProfile } from './models';

/**
 * Logins managed by the admin (Settings → Users). The admin = the user who did the one-time setup
 * (settings/setup.ownerUid). Free Spark plan, no Cloud Functions: a new login is created through a
 * short-lived SECOND Firebase app, so the admin's own session is never replaced.
 */
@Injectable({ providedIn: 'root' })
export class UsersService {
  private db = inject(DbService);
  private auth = inject(AuthService);

  private readonly adminUid = signal<string | null>(null);
  /** The MAIN admin (did the one-time setup) — can never be changed or switched off. */
  readonly mainAdminUid = this.adminUid.asReadonly();
  /** Main admin, or a user marked admin: true by an admin. */
  readonly isAdmin = computed(
    () => !!this.auth.user() && (this.auth.user()!.uid === this.adminUid() || this.auth.profile()?.admin === true),
  );

  constructor() {
    // Know who the admin is as soon as someone is signed in (admin-only buttons: Users, Delete farmer/driver).
    effect(() => {
      if (this.auth.user()) void this.loadAdmin();
      else this.adminUid.set(null);
    });
  }

  /** Reads settings/setup once to know who the admin is. */
  async loadAdmin(): Promise<boolean> {
    try {
      const s = await this.db.get<{ ownerUid: string }>('settings', 'setup');
      this.adminUid.set(s?.ownerUid ?? null);
    } catch {
      /* offline */
    }
    return this.isAdmin();
  }

  list(): Promise<Doc<UserProfile>[]> {
    return this.db.list<UserProfile>(this.db.q('users', orderBy('username')));
  }

  /** Creates the auth account (second app) + the users/{uid} profile (admin's session). */
  async create(name: string, username: string, password: string, lang: UserProfile['lang'], admin = false): Promise<void> {
    const app = initializeApp(environment.firebase, `add-user-${Date.now()}`);
    try {
      const auth2 = initializeAuth(app, { persistence: inMemoryPersistence });
      if (environment.useEmulators) connectAuthEmulator(auth2, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });
      const cred = await createUserWithEmailAndPassword(auth2, usernameToEmail(username), password);
      const uid = cred.user.uid;
      try {
        await this.db.commitStrict((b) =>
          b.set('users', uid, {
            ...this.db.stampCreate({}),
            name: name.trim(),
            username: username.trim().toLowerCase(),
            role: 'owner',
            lang,
            active: true,
            admin,
          }),
        );
      } catch (e) {
        // Profile could not be saved → remove the half-made login so the username is free again.
        await cred.user.delete().catch(() => undefined);
        throw e;
      }
      await signOut(auth2).catch(() => undefined);
    } finally {
      await deleteApp(app).catch(() => undefined);
    }
  }

  /** Give / take admin rights (never for yourself or the main admin — rules enforce it too). */
  setAdmin(uid: string, admin: boolean) {
    return this.db.update('users', uid, { admin });
  }

  /** Switch a login off (cannot log in any more, signed out at once) or back on. */
  setActive(uid: string, active: boolean) {
    return this.db.update('users', uid, { active });
  }
}
