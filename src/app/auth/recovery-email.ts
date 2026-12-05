import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, authErr } from '../core/auth.service';
import { AppButton } from '../shared/button';
import { FieldError } from '../shared/field-error';

/**
 * Add / change the user's recovery email (for "Forgot password?" on the login page).
 * Firebase mails a link to that address; the account switches to it once the link is opened.
 */
@Component({
  selector: 'app-recovery-email',
  imports: [AppButton, ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressBarModule, TranslocoPipe, FieldError],
  templateUrl: './recovery-email.html',
})
export class RecoveryEmail {
  private fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** Address the verification link was sent to (success state). */
  readonly sentTo = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(100)]],
    password: ['', Validators.required],
  });

  async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    const v = this.form.getRawValue();
    try {
      await this.auth.setRecoveryEmail(v.password, v.email);
      this.sentTo.set(v.email.trim().toLowerCase());
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      this.error.set(
        /email-already-in-use/.test(code)
          ? 'recovery.err.used'
          : /invalid-new-email|invalid-email/.test(code)
            ? 'recovery.err.invalid'
            : /operation-not-allowed/.test(code)
              ? 'recovery.err.notAllowed'
              : 'auth.err.' + authErr(e),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
