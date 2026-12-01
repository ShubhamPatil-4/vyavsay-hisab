import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, authErr, homeFor } from '../core/auth.service';
import { LangToggle } from '../shared/lang-toggle';
import { FieldError } from '../shared/field-error';

/** Owner login: username + password (no OTP / SMS). */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe, LangToggle, FieldError],
  template: `
    <div class="auth-page">
      <div class="auth-top"><app-lang-toggle /></div>
      <form class="auth-card card" [formGroup]="form" (ngSubmit)="submit()">
        <div class="auth-logo"><mat-icon>agriculture</mat-icon></div>
        <h1>{{ 'app.name' | transloco }}</h1>
        <p class="muted">{{ 'auth.loginHint' | transloco }}</p>

        <mat-form-field>
          <mat-label>{{ 'auth.username' | transloco }}</mat-label>
          <input matInput formControlName="username" autocomplete="username" autocapitalize="none" spellcheck="false" />
          <mat-icon matPrefix>person</mat-icon>
          <mat-error><app-field-error [control]="form.controls.username" /></mat-error>
        </mat-form-field>

        <mat-form-field>
          <mat-label>{{ 'auth.password' | transloco }}</mat-label>
          <input matInput formControlName="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" />
          <mat-icon matPrefix>lock</mat-icon>
          <button mat-icon-button matSuffix type="button" (click)="show.set(!show())" [attr.aria-label]="'auth.showPassword' | transloco">
            <mat-icon>{{ show() ? 'visibility_off' : 'visibility' }}</mat-icon>
          </button>
          <mat-error><app-field-error [control]="form.controls.password" /></mat-error>
        </mat-form-field>

        @if (error()) {
          <p class="form-error" role="alert">{{ 'auth.err.' + error() | transloco }}</p>
        }
        @if (busy()) {
          <mat-progress-bar mode="indeterminate" />
        }
        <button mat-flat-button class="big" type="submit" [disabled]="busy()">{{ 'auth.login' | transloco }}</button>
        <p class="muted small">{{ 'auth.forgotHint' | transloco }}</p>
        <a class="muted small" routerLink="/setup">{{ 'setup.link' | transloco }}</a>
      </form>
    </div>
  `,
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly show = signal(false);

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  async submit(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const { username, password } = this.form.getRawValue();
      const p = await this.auth.login(username, password);
      await this.router.navigateByUrl(homeFor(p.role));
    } catch (e) {
      this.error.set(authErr(e));
    } finally {
      this.busy.set(false);
    }
  }
}
