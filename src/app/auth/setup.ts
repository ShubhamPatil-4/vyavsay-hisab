import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, MOBILE_RE, PASSWORD_MIN, USERNAME_RE, authErr } from '../core/auth.service';
import { DbService } from '../core/db.service';
import { LangService } from '../core/lang.service';
import { DEFAULT_RATES } from '../core/models';
import { LangToggle } from '../shared/lang-toggle';
import { FieldError } from '../shared/field-error';
import { AppButton } from '../shared/button';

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
  imports: [AppButton, ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressBarModule, TranslocoPipe, LangToggle, FieldError],
  templateUrl: './setup.html',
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
