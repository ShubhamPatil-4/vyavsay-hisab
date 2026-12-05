import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  Auth,
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  verifyBeforeUpdateEmail,
} from '@angular/fire/auth';
import { doc, onSnapshot, Unsubscribe } from '@angular/fire/firestore';
import { environment } from '../../environments/environment';
import { DbService } from './db.service';
import { Doc, Role, UserProfile } from './models';

/** 10-digit mobile (farmer/driver contact numbers). */
export const MOBILE_RE = /^\d{10}$/;
/** Login username: 3–30 chars, lowercase letters, digits, . _ - */
export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
/** Firebase requires passwords of at least 6 characters. */
export const PASSWORD_MIN = 6;

/** Username → internal Firebase email (never shown to the user). */
export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${environment.emailDomain}`;
}

/** True for the internal username@domain address (no real inbox behind it). */
export const isInternalEmail = (email: string | null | undefined): boolean => !email || email.endsWith('@' + environment.emailDomain);

/** "shubham@gmail.com" → "sh****@gmail.com" (shown after sending a reset link). */
export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 2)}${'*'.repeat(Math.max(2, name.length - 2))}@${domain}`;
}

/** Public login lookup doc logins/{username}: written by the user when they add a recovery email. */
interface LoginDoc {
  uid: string;
  email: string;
}

/** Only the owner can log in (single-admin app). */
export function homeFor(role: Role | undefined): string {
  return role === 'owner' ? '/owner' : '/login';
}

/** Error codes surfaced to the UI (translated under auth.err.*). */
export type AuthErr = 'wrong' | 'inactive' | 'noProfile' | 'exists' | 'weak' | 'network' | 'tooMany' | 'unknown';

export function authErr(e: unknown): AuthErr {
  const code = (e as { code?: string })?.code ?? (e as Error)?.message ?? '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(code)) return 'wrong';
  if (/email-already-in-use/.test(code)) return 'exists';
  if (/weak-password/.test(code)) return 'weak';
  if (/network/.test(code)) return 'network';
  if (/too-many-requests/.test(code)) return 'tooMany';
  if (code === 'inactive' || code === 'noProfile') return code;
  return 'unknown';
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly db = inject(DbService);
  private readonly router = inject(Router);

  readonly user = signal<User | null>(null);
  readonly profile = signal<Doc<UserProfile> | null>(null);
  readonly role = computed(() => this.profile()?.role);
  readonly isActive = computed(() => this.profile()?.active === true);

  private unsubProfile: Unsubscribe | null = null;
  private resolveReady!: () => void;
  /** Resolves once the first auth state (and profile, if signed in) is known. */
  readonly ready = new Promise<void>((r) => (this.resolveReady = r));

  constructor() {
    this.db.run(() =>
      onAuthStateChanged(this.auth, (u) => {
        this.user.set(u);
        this.watchProfile(u);
      }),
    );
  }

  private watchProfile(u: User | null): void {
    this.unsubProfile?.();
    this.unsubProfile = null;
    if (!u) {
      this.profile.set(null);
      this.resolveReady();
      return;
    }
    this.unsubProfile = this.db.run(() =>
      onSnapshot(
        doc(this.db.fs, 'users', u.uid),
        (snap) => {
          const p = snap.exists() ? ({ id: snap.id, ...(snap.data() as UserProfile) } as Doc<UserProfile>) : null;
          this.profile.set(p);
          this.resolveReady();
          // Disabled while signed in → sign out immediately.
          if (p && !p.active) void this.logout();
        },
        () => {
          this.profile.set(null);
          this.resolveReady();
        },
      ),
    );
  }

  /** Waits until the profile for the current user has been loaded (or there is no user). */
  async waitForProfile(timeoutMs = 8000): Promise<Doc<UserProfile> | null> {
    await this.ready;
    const start = Date.now();
    while (this.user() && !this.profile() && Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 50));
    }
    return this.profile();
  }

  /** Recovery email saved for this username (public lookup), or null. */
  private async recoveryFor(username: string): Promise<string | null> {
    try {
      const d = await this.db.get<LoginDoc>('logins', username.trim().toLowerCase());
      return d?.email ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Username → Firebase sign-in. A user who added a recovery email signs in with that email (Firebase
   * moves the account to it once the link is clicked); until then — or without one — the internal
   * username@domain address is used. Both are tried, so the change-over never locks anybody out.
   */
  private async signIn(username: string, password: string) {
    const tries = [...new Set([await this.recoveryFor(username), usernameToEmail(username)].filter((e): e is string => !!e))];
    let last: unknown;
    for (const email of tries) {
      try {
        return await this.db.run(() => signInWithEmailAndPassword(this.auth, email, password));
      } catch (e) {
        last = e;
        if (!/invalid-credential|wrong-password|user-not-found|invalid-login/.test((e as { code?: string })?.code ?? '')) throw e;
      }
    }
    throw last;
  }

  async login(username: string, password: string): Promise<Doc<UserProfile>> {
    const cred = await this.signIn(username, password);
    this.user.set(cred.user);
    this.watchProfile(cred.user);
    const p = await this.waitForProfile();
    if (!p) {
      await this.logout(false);
      throw Object.assign(new Error('noProfile'), { code: 'noProfile' });
    }
    if (!p.active) {
      await this.logout(false);
      throw Object.assign(new Error('inactive'), { code: 'inactive' });
    }
    return p;
  }

  /** Creates the owner auth account (setup page). Signs in as that user. */
  async createOwnAccount(username: string, password: string): Promise<User> {
    const cred = await this.db.run(() => createUserWithEmailAndPassword(this.auth, usernameToEmail(username), password));
    return cred.user;
  }

  async logout(navigate = true): Promise<void> {
    this.unsubProfile?.();
    this.unsubProfile = null;
    await this.db.run(() => signOut(this.auth));
    this.profile.set(null);
    if (navigate) await this.router.navigateByUrl('/login');
  }

  // ---------- Forgot password (self-service via recovery email) ----------
  /** Current recovery email of the signed-in user (null = none yet / not verified yet). */
  readonly recoveryEmail = computed(() => {
    const e = this.user()?.email;
    return isInternalEmail(e) ? null : (e ?? null);
  });

  /** Sends Firebase's reset link to the username's recovery email. Returns the masked email, or null if none is set. */
  async sendReset(username: string): Promise<string | null> {
    const email = await this.recoveryFor(username);
    if (!email) return null;
    await this.db.run(() => sendPasswordResetEmail(this.auth, email));
    return maskEmail(email);
  }

  /**
   * Adds / changes the recovery email: confirms the password, saves the public lookup doc, then Firebase
   * mails a verification link — the account switches to that email only after the link is clicked.
   */
  async setRecoveryEmail(password: string, email: string): Promise<void> {
    const u = this.auth.currentUser;
    const p = this.profile();
    if (!u?.email || !p) throw new Error('noUser');
    await this.db.run(() => reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, password)));
    const clean = email.trim().toLowerCase();
    await this.db.commitStrict((b) => b.set('logins', p.username, this.db.stampCreate({ uid: u.uid, email: clean })));
    await this.db.run(() => verifyBeforeUpdateEmail(u, clean));
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    const u = this.auth.currentUser;
    if (!u?.email) throw new Error('noUser');
    const cred = EmailAuthProvider.credential(u.email, oldPassword);
    await this.db.run(() => reauthenticateWithCredential(u, cred));
    await this.db.run(() => updatePassword(u, newPassword));
  }
}
