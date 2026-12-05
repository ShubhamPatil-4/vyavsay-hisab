import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { PASSWORD_MIN, USERNAME_RE, AuthErr, authErr } from '../core/auth.service';
import { LangService } from '../core/lang.service';
import { UsersService } from '../core/users.service';
import { passwordMatch } from '../auth/setup';
import { AppButton } from '../shared/button';
import { FieldError } from '../shared/field-error';

/** Admin only: create another login (name, username, password). */
@Component({
  selector: 'app-user-form',
  imports: [AppButton, ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatProgressBarModule, MatRadioModule, TranslocoPipe, FieldError],
  templateUrl: './user-form.html',
  styleUrl: './user-form.scss',
})
export class UserForm {
  private fb = inject(FormBuilder);
  private users = inject(UsersService);
  private lang = inject(LangService);
  private ref = inject(MatDialogRef<UserForm, boolean>);
  readonly busy = signal(false);
  readonly error = signal<AuthErr | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      name: ['', [Validators.required, Validators.maxLength(60)]],
      username: ['', [Validators.required, Validators.pattern(USERNAME_RE)]],
      password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN)]],
      password2: ['', Validators.required],
      admin: [false],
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
      await this.users.create(v.name, v.username, v.password, this.lang.lang(), v.admin);
      this.ref.close(true);
    } catch (e) {
      this.error.set(authErr(e));
    } finally {
      this.busy.set(false);
    }
  }
}
