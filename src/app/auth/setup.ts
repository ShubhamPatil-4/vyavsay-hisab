import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, MOBILE_RE, PASSWORD_MIN, USERNAME_RE, authErr } from '../core/auth.service';
import { DbService } from '../core/db.service';
import { LangService } from '../core/lang.service';
import { DEFAULT_RATES } from '../core/models';
import { LangToggle } from '../shared/lang-toggle';
import { FieldError } from '../shared/field-error';

/** Group validator: `password2` must equal `password`. */
export function passwordMatch(g: AbstractControl): ValidationErrors | null {
  const pw = g.get('password')?.value;
  const c = g.get('password2');
  if (!c) return null;
  if (pw !== c.value) {
    if (!c.errors?.['mismatch']) c.setErrors({ ...(c.errors ?? {}), mismatch: true });
    return { mismatch: true };
  }
  if (c.errors?.['mismatch']) {
    const { mismatch: _m, ...rest } = c.errors;
    c.setErrors(Object.keys(rest).length ? rest : null);
  }
  return null;
}

/**
 * One-time setup: creates the single owner (admin) account.
 * Works only while settings/setup does not exist; security rules enforce the same lock.
 */
@Component({
  selector: 'app-setup',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe, LangToggle, FieldError],
  template: `
    <div class="auth-page">
      <div class="auth-top"><app-lang-toggle /></div>
      <div class="auth-card card">
        <div class="auth-logo"><mat-icon>admin_panel_settings</mat-icon></div>
        <h1>{{ 'setup.title' | transloco }}</h1>
        @if (state() === 'checking') {
          <mat-progress-bar mode="indeterminate" />
        } @else if (state() === 'locked') {
          <p role="status">{{ 'setup.locked' | transloco }}</p>
          <a mat-flat-button class="big" routerLink="/login">{{ 'auth.login' | transloco }}</a>
        } @else {
          <p class="muted">{{ 'setup.hint' | transloco }}</p>
          <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
            <mat-form-field>
              <mat-label>{{ 'settings.businessName' | transloco }}</mat-label>
              <input matInput formControlName="businessName" maxlength="60" />
              <mat-error><app-field-error [control]="form.controls.businessName" /></mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'setup.ownerName' | transloco }}</mat-label>
              <input matInput formControlName="name" maxlength="60" autocomplete="name" />
              <mat-error><app-field-error [control]="form.controls.name" /></mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'settings.ownerMobile' | transloco }}</mat-label>
              <input matInput formControlName="mobile" type="tel" inputmode="numeric" maxlength="10" />
              <mat-hint>{{ 'common.optional' | transloco }}</mat-hint>
              <mat-error><app-field-error [control]="form.controls.mobile" kind="mobile" /></mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'auth.username' | transloco }}</mat-label>
              <input matInput formControlName="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" />
              <mat-hint>{{ 'auth.usernameHint' | transloco }}</mat-hint>
              <mat-error><app-field-error [control]="form.controls.username" kind="username" /></mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'auth.newPassword' | transloco }}</mat-label>
              <input matInput formControlName="password" type="password" autocomplete="new-password" />
              <mat-hint>{{ 'auth.passwordHint' | transloco }}</mat-hint>
              <mat-error><app-field-error [control]="form.controls.password" kind="password" /></mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'auth.confirmPassword' | transloco }}</mat-label>
              <input matInput formControlName="password2" type="password" autocomplete="new-password" />
              <mat-error><app-field-error [control]="form.controls.password2" kind="password" /></mat-error>
            </mat-form-field>
            @if (error()) {
              <p class="form-error" role="alert">{{ 'auth.err.' + error() | transloco }}</p>
            }
            @if (busy()) {
              <mat-progress-bar mode="indeterminate" />
            }
            <button mat-flat-button class="big" type="submit" [disabled]="busy()">{{ 'setup.create' | transloco }}</button>
          </form>
        }
      </div>
    </div>
  `,
})
export class Setup implements OnInit {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private db = inject(DbService);
  private lang = inject(LangService);
  private router = inject(Router);
  readonly state = signal<'checking' | 'open' | 'locked'>('checking');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      businessName: ['', [Validators.required, Validators.maxLength(60)]],
      name: ['', [Validators.required, Validators.maxLength(60)]],
      mobile: ['', [Validators.pattern(MOBILE_RE)]],
      username: ['', [Validators.required, Validators.pattern(USERNAME_RE)]],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN)]],
      password2: ['', [Validators.required]],
    },
    { validators: passwordMatch },
  );

  async ngOnInit(): Promise<void> {
    try {
      const s = await this.db.get('settings', 'setup');
      this.state.set(s ? 'locked' : 'open');
    } catch {
      this.state.set('open');
    }
  }

  async submit(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    const v = this.form.getRawValue();
    try {
      const user = await this.auth.createOwnAccount(v.username, v.password);
      const uid = user.uid;
      const now = this.db.now();
      const meta = { business: 'spray', createdAt: now, updatedAt: now, createdBy: uid, updatedBy: uid };
      try {
        await this.db.commitStrict((b) => {
          b.set('users', uid, {
            ...meta,
            name: v.name.trim(),
            username: v.username.trim().toLowerCase(),
            role: 'owner',
            lang: this.lang.lang(),
            active: true,
          });
          b.set('settings', 'app', { ...meta, ownerUid: uid, businessName: v.businessName.trim(), ownerMobile: v.mobile, upiId: '' });
          b.set('settings', 'setup', { ...meta, done: true, ownerUid: uid });
          b.set('settings', 'rates', { ...meta, ...DEFAULT_RATES });
        });
      } catch (e) {
        // Setup was already done by someone else — remove the orphan auth account.
        await user.delete().catch(() => undefined);
        this.state.set('locked');
        throw e;
      }
      await this.auth.waitForProfile();
      await this.router.navigateByUrl('/owner');
    } catch (e) {
      this.error.set(authErr(e));
    } finally {
      this.busy.set(false);
    }
  }
}
