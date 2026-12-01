import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, authErr, homeFor } from '../core/auth.service';
import { LangToggle } from '../shared/lang-toggle';
import { FieldError } from '../shared/field-error';

/**
 * Owner login: username + password (no OTP / SMS).
 * Phone (<600):     app-style — centred brand header, form as a full-height bottom sheet.
 * Tablet (600–1023): full blue background, form card centred.
 * Desktop (≥1024):   split screen — brand panel left, form right.
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, TranslocoPipe, LangToggle, FieldError],
  template: `
    <div class="login">
      <div class="lang"><app-lang-toggle /></div>

      <section class="hero">
        <div class="blob b1"></div>
        <div class="blob b2"></div>
        <div class="hero-inner">
          <div class="brand">
            <span class="brand-mark"><mat-icon>agriculture</mat-icon></span>
            <span class="brand-name">{{ 'app.name' | transloco }}</span>
          </div>
          <p class="tagline">{{ 'auth.tagline' | transloco }}</p>
          <ul class="features">
            <li><span class="f-icon"><mat-icon>water_drop</mat-icon></span>{{ 'auth.feat1' | transloco }}</li>
            <li><span class="f-icon"><mat-icon>account_balance_wallet</mat-icon></span>{{ 'auth.feat2' | transloco }}</li>
            <li><span class="f-icon"><mat-icon>summarize</mat-icon></span>{{ 'auth.feat3' | transloco }}</li>
          </ul>
        </div>
      </section>

      <section class="pane">
        <form class="login-card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <header>
            <h1>{{ 'auth.welcome' | transloco }} 👋</h1>
            <p class="muted">{{ 'auth.loginHint' | transloco }}</p>
          </header>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'auth.username' | transloco }}</mat-label>
            <mat-icon matPrefix>person_outline</mat-icon>
            <input
              matInput
              formControlName="username"
              autocomplete="username"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="next"
            />
            <mat-error><app-field-error [control]="form.controls.username" /></mat-error>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'auth.password' | transloco }}</mat-label>
            <mat-icon matPrefix>lock_outline</mat-icon>
            <input
              matInput
              formControlName="password"
              [type]="show() ? 'text' : 'password'"
              autocomplete="current-password"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="go"
              (keydown)="caps($event)"
              (keyup)="caps($event)"
              (blur)="capsOn.set(false)"
            />
            <button
              mat-icon-button
              matSuffix
              type="button"
              class="eye"
              (click)="show.set(!show())"
              [attr.aria-label]="'auth.showPassword' | transloco"
              [attr.aria-pressed]="show()"
            >
              <mat-icon>{{ show() ? 'visibility_off' : 'visibility' }}</mat-icon>
            </button>
            @if (capsOn()) {
              <mat-hint class="caps">{{ 'auth.capsLock' | transloco }}</mat-hint>
            }
            <mat-error><app-field-error [control]="form.controls.password" /></mat-error>
          </mat-form-field>

          @if (error()) {
            <div class="alert" role="alert">
              <mat-icon>error_outline</mat-icon>
              <span>{{ 'auth.err.' + error() | transloco }}</span>
            </div>
          }

          <button mat-flat-button class="submit" type="submit" [disabled]="busy()">
            @if (busy()) {
              <mat-spinner diameter="22" />
            } @else {
              <span class="submit-label">{{ 'auth.login' | transloco }}<mat-icon>arrow_forward</mat-icon></span>
            }
          </button>

          <div class="help">
            <mat-icon>help_outline</mat-icon>
            <p>{{ 'auth.forgotHint' | transloco }}</p>
          </div>

          <a class="setup-link" routerLink="/setup">
            <mat-icon>admin_panel_settings</mat-icon>
            {{ 'setup.link' | transloco }}
          </a>

          <p class="secure"><mat-icon>verified_user</mat-icon>{{ 'auth.secure' | transloco }}</p>
        </form>
      </section>
    </div>
  `,
  styles: `
    :host {
      display: block;
      --hero-bg:
        radial-gradient(120% 90% at 0% 0%, #2a73e0 0%, transparent 60%),
        linear-gradient(150deg, #0b4fb3 0%, #083b87 100%);
    }
    :host-context(html.dark-theme) {
      --hero-bg:
        radial-gradient(120% 90% at 0% 0%, #1f4f9c 0%, transparent 60%),
        linear-gradient(150deg, #0d2d5e 0%, #0a1d3b 100%);
    }

    /* =========================================================
       PHONE (default): brand header + full-height bottom sheet
       ========================================================= */
    .login {
      position: relative;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      background: var(--hero-bg);
      background-attachment: fixed;
      overflow-x: hidden;
    }
    .lang {
      position: absolute;
      z-index: 2;
      top: calc(12px + env(safe-area-inset-top));
      right: 12px;
      ::ng-deep .lang-toggle {
        background: rgb(255 255 255 / 94%);
        border-color: transparent;
      }
      ::ng-deep .mat-button-toggle-appearance-standard {
        color: #1d1d22;
      }
      ::ng-deep .mat-button-toggle-checked {
        background: #dbe6f8;
        color: #0b4fb3;
        font-weight: 600;
      }
    }

    .hero {
      position: relative;
      flex: none;
      color: #fff;
      text-align: center;
      padding: calc(64px + env(safe-area-inset-top)) 24px 40px;
    }
    .blob {
      position: absolute;
      border-radius: 50%;
      pointer-events: none;
      background: rgb(255 255 255 / 8%);
    }
    .b1 {
      width: 240px;
      height: 240px;
      right: -100px;
      top: -90px;
    }
    .b2 {
      width: 160px;
      height: 160px;
      left: -70px;
      bottom: -30px;
      background: rgb(255 255 255 / 6%);
    }
    .hero-inner {
      position: relative;
      max-width: 440px;
      margin: 0 auto;
    }
    .brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .brand-mark {
      flex: none;
      display: grid;
      place-items: center;
      width: 72px;
      height: 72px;
      border-radius: 22px;
      background: rgb(255 255 255 / 16%);
      border: 1px solid rgb(255 255 255 / 28%);
      box-shadow: 0 8px 24px rgb(0 0 0 / 15%);
      mat-icon {
        font-size: 40px;
        width: 40px;
        height: 40px;
      }
    }
    .brand-name {
      min-width: 0;
      font-size: 26px;
      font-weight: 700;
      line-height: 1.3;
    }
    .tagline {
      margin: 8px auto 0;
      max-width: 320px;
      font-size: 15px;
      line-height: 1.5;
      opacity: 0.9;
    }
    .features {
      display: none;
      list-style: none;
      margin: 36px 0 0;
      padding: 0;
      flex-direction: column;
      gap: 18px;
      li {
        display: flex;
        align-items: center;
        gap: 14px;
        font-size: 16px;
        opacity: 0.95;
      }
    }
    .f-icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: rgb(255 255 255 / 14%);
      mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
    }

    .pane {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;
    }
    .login-card {
      flex: 1 0 auto;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 28px 20px calc(16px + env(safe-area-inset-bottom));
      border-radius: 28px 28px 0 0;
      background: var(--app-surface);
      box-shadow: 0 -8px 30px rgb(0 0 0 / 12%);
    }
    header {
      margin-bottom: 18px;
      h1 {
        margin: 0;
        font-size: 24px;
        line-height: 1.3;
        font-weight: 700;
      }
      p {
        margin: 4px 0 0;
      }
    }
    mat-form-field {
      width: 100%;
      --mat-form-field-container-text-size: 16px; /* ≥16px: no iOS zoom on focus */
      --mdc-outlined-text-field-container-shape: 14px;
      --mat-form-field-outlined-container-shape: 14px;
    }
    mat-icon[matPrefix] {
      color: var(--app-muted);
      margin: 0 2px 0 12px;
    }
    .eye {
      margin-right: 4px;
    }
    .caps {
      color: #a15c00;
      font-weight: 600;
    }
    .alert {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      margin-bottom: 8px;
      border-radius: 12px;
      background: var(--app-gave-soft);
      color: var(--app-gave);
      font-weight: 500;
      mat-icon {
        flex: none;
      }
    }
    .submit {
      width: 100%;
      height: 54px;
      margin-top: 6px;
      border-radius: 14px;
      font-size: 17px;
      font-weight: 600;
      box-shadow: 0 6px 16px rgb(11 79 179 / 28%);
      .submit-label {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      mat-spinner {
        margin: 0 auto;
        --mat-progress-spinner-active-indicator-color: #fff;
        --mdc-circular-progress-active-indicator-color: #fff;
      }
    }
    .help {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-top: 18px;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--app-primary-soft);
      font-size: 14px;
      line-height: 1.45;
      mat-icon {
        flex: none;
        color: var(--app-primary-strong);
        font-size: 20px;
        width: 20px;
        height: 20px;
        margin-top: 1px;
      }
      p {
        margin: 0;
        min-width: 0;
        overflow-wrap: anywhere;
      }
    }
    .setup-link {
      align-self: stretch;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 48px;
      margin-top: 12px;
      padding: 0 14px;
      border-radius: 14px;
      border: 1px solid var(--app-border);
      color: var(--app-primary-strong);
      font-weight: 600;
      text-decoration: none;
      mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      &:hover,
      &:focus-visible {
        background: var(--app-primary-soft);
      }
    }
    .secure {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      margin: auto 0 0; /* push to the bottom of the sheet */
      padding-top: 20px;
      font-size: 13px;
      color: var(--app-muted);
      text-align: center;
      mat-icon {
        flex: none;
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: var(--app-got);
      }
    }

    /* Very small / short phones: tighten the header so the form is visible */
    @media (max-width: 359px), (max-height: 640px) {
      .hero {
        padding-top: calc(56px + env(safe-area-inset-top));
        padding-bottom: 28px;
      }
      .brand-mark {
        width: 56px;
        height: 56px;
        border-radius: 18px;
        mat-icon {
          font-size: 32px;
          width: 32px;
          height: 32px;
        }
      }
      .brand-name {
        font-size: 22px;
      }
      .tagline {
        display: none;
      }
    }

    /* =========================================================
       TABLET: full blue background, floating centred card
       ========================================================= */
    @media (min-width: 600px) {
      .login {
        justify-content: center;
        padding: 48px 24px;
      }
      .lang {
        top: 20px;
        right: 24px;
      }
      .hero {
        padding: 0 0 28px;
      }
      .b1 {
        position: fixed;
        width: 420px;
        height: 420px;
        right: -160px;
        top: -160px;
      }
      .b2 {
        position: fixed;
        width: 320px;
        height: 320px;
        left: -120px;
        bottom: -120px;
        top: auto;
      }
      .pane {
        flex: none;
        align-items: center;
      }
      .login-card {
        flex: none;
        max-width: 460px;
        padding: 32px 32px 20px;
        border-radius: 24px;
        border: 1px solid var(--card-border);
        box-shadow: 0 24px 60px rgb(0 0 0 / 22%);
      }
      .secure {
        margin-top: 8px;
      }
    }

    /* =========================================================
       DESKTOP: split screen
       ========================================================= */
    @media (min-width: 1024px) {
      .login {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        padding: 0;
        background: var(--app-bg);
      }
      .lang {
        top: 24px;
        right: 32px;
        ::ng-deep .lang-toggle {
          background: var(--app-surface);
          border-color: var(--app-border);
        }
      }
      .hero {
        display: flex;
        align-items: center;
        overflow: hidden;
        text-align: left;
        padding: 48px 56px;
        background: var(--hero-bg);
      }
      .b1,
      .b2 {
        position: absolute;
      }
      .b1 {
        width: 440px;
        height: 440px;
        right: -150px;
        top: -150px;
      }
      .b2 {
        width: 320px;
        height: 320px;
        left: -100px;
        bottom: -120px;
      }
      .hero-inner {
        max-width: 460px;
      }
      .brand {
        flex-direction: row;
        gap: 14px;
      }
      .brand-mark {
        width: 64px;
        height: 64px;
        border-radius: 20px;
        mat-icon {
          font-size: 36px;
          width: 36px;
          height: 36px;
        }
      }
      .brand-name {
        font-size: 28px;
      }
      .tagline {
        margin: 28px 0 0;
        max-width: none;
        font-size: 30px;
        font-weight: 700;
        line-height: 1.35;
        opacity: 1;
      }
      .features {
        display: flex;
      }
      .pane {
        justify-content: center;
        padding: 88px 32px 32px;
      }
      .login-card {
        max-width: 440px;
        background: var(--card-bg);
        box-shadow: var(--card-shadow);
      }
    }
  `,
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly show = signal(false);
  readonly capsOn = signal(false);

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  caps(e: KeyboardEvent): void {
    this.capsOn.set(!!e.getModifierState?.('CapsLock'));
  }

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
