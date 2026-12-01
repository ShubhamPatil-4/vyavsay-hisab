import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, PASSWORD_MIN, authErr } from '../core/auth.service';
import { UiService } from '../shared/ui.service';
import { FieldError } from '../shared/field-error';
import { passwordMatch } from './setup';
import { AppButton } from '../shared/button';

@Component({
  selector: 'app-change-password',
  imports: [AppButton, ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatProgressBarModule, TranslocoPipe, FieldError],
  templateUrl: './change-password.html',
})
export class ChangePassword {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private ref = inject(MatDialogRef<ChangePassword>);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = this.fb.nonNullable.group(
    {
      old: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN)]],
      password2: ['', Validators.required],
    },
    { validators: passwordMatch },
  );

  async save(): Promise<void> {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const v = this.form.getRawValue();
      await this.auth.changePassword(v.old, v.password);
      this.ui.toast('auth.passwordChanged');
      this.ref.close(true);
    } catch (e) {
      this.error.set(authErr(e));
    } finally {
      this.busy.set(false);
    }
  }
}
