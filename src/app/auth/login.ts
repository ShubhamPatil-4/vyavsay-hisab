import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, authErr, homeFor } from '../core/auth.service';
import { LangToggle } from '../shared/lang-toggle';
import { FieldError } from '../shared/field-error';
import { AppButton } from '../shared/button';

interface Slide {
  img: string;
  title: string;
  text: string;
  chip: string;
  icon: string;
  /** object-position: keeps the subject in view when the frame crops the picture. */
  focus: string;
  /** Panel gradient (from → to). */
  a1: string;
  a2: string;
}

/** Autoplay interval — must match the dot progress animation (it drives `next()` via animationend). */
const SLIDE_MS = 6000;

/**
 * Owner login: username + password (no OTP / SMS).
 * Left/top: animated spraying slider (image + coloured text panel, arrows, dots, swipe, autoplay).
 * Phone (<600):      brand + compact slider on top, form as a bottom sheet.
 * Tablet (600–1023): slider (image beside panel) above a centred form card.
 * Desktop (≥1024):   split screen — slider left, form right, on a light farm backdrop.
 * Follows the theme chosen inside the app (html.dark-theme is set from localStorage in index.html).
 */
@Component({
  selector: 'app-login',
  imports: [AppButton, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, TranslocoPipe, LangToggle, FieldError],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly show = signal(false);
  readonly capsOn = signal(false);

  // Forgot password (self-service via recovery email)
  readonly forgotOpen = signal(false);
  readonly forgotBusy = signal(false);
  readonly forgotSentTo = signal<string | null>(null);
  readonly forgotNone = signal(false);
  readonly forgotError = signal<string | null>(null);

  readonly slideMs = SLIDE_MS;
  readonly slides: Slide[] = [
    { img: 'login/tractor.svg', title: 'auth.s1Title', text: 'auth.feat1', chip: 'auth.s1Chip', icon: 'calculate', focus: '50% 78%', a1: '#e3a13c', a2: '#b56a10' },
    { img: 'login/vineyard.svg', title: 'auth.s2Title', text: 'auth.feat2', chip: 'auth.s2Chip', icon: 'account_balance_wallet', focus: '50% 62%', a1: '#4c9a3f', a2: '#22622a' },
    { img: 'login/drone.svg', title: 'auth.s3Title', text: 'auth.feat3', chip: 'auth.s3Chip', icon: 'summarize', focus: '50% 42%', a1: '#8d6e63', a2: '#5d4037' },
  ];
  readonly idx = signal(0);
  readonly hover = signal(false);
  readonly focusIn = signal(false);
  private touchX: number | null = null;

  /** 3D tilt of the slider stage, following the mouse (not touch; off for reduced motion). */
  readonly rx = signal(0);
  readonly ry = signal(0);
  readonly tracking = signal(false);
  private readonly reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  tiltMove(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || this.reduceMotion) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; // -0.5 … 0.5
    const y = (e.clientY - r.top) / r.height - 0.5;
    this.tracking.set(true);
    this.ry.set(+(x * 14).toFixed(2));
    this.rx.set(+(-y * 10).toFixed(2));
  }
  tiltReset(): void {
    this.tracking.set(false);
    this.rx.set(0);
    this.ry.set(0);
  }

  /** Pause autoplay while a mouse is over the slider or it has keyboard focus (not after a tap/click). */
  paused(): boolean {
    return this.hover() || this.focusIn();
  }
  isKeyboardFocus(e: FocusEvent): boolean {
    const t = e.target as HTMLElement | null;
    return !!t?.matches?.(':focus-visible');
  }

  go(i: number): void {
    const n = this.slides.length;
    this.idx.set(((i % n) + n) % n);
  }
  next(): void {
    this.go(this.idx() + 1);
  }
  prev(): void {
    this.go(this.idx() - 1);
  }

  touchStart(e: TouchEvent): void {
    this.touchX = e.changedTouches[0]?.clientX ?? null;
  }
  touchEnd(e: TouchEvent): void {
    if (this.touchX === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? this.touchX) - this.touchX;
    this.touchX = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0) this.next();
    else this.prev();
  }

  openForgot(): void {
    this.forgotOpen.set(true);
    this.forgotSentTo.set(null);
    this.forgotNone.set(false);
    this.forgotError.set(null);
  }

  closeForgot(): void {
    this.forgotOpen.set(false);
  }

  /** Needs the username typed above; the link goes to the recovery email saved for it. */
  async sendReset(): Promise<void> {
    const c = this.form.controls.username;
    this.forgotError.set(null);
    this.forgotNone.set(false);
    if (c.invalid) {
      c.markAsTouched();
      this.forgotError.set('forgot.needUser');
      return;
    }
    this.forgotBusy.set(true);
    try {
      const to = await this.auth.sendReset(c.value);
      if (to) this.forgotSentTo.set(to);
      else this.forgotNone.set(true);
    } catch (e) {
      this.forgotError.set('auth.err.' + authErr(e));
    } finally {
      this.forgotBusy.set(false);
    }
  }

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

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });
}
