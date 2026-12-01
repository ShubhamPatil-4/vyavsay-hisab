import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService, PASSWORD_MIN, authErr } from '../core/auth.service';
import { UiService } from '../shared/ui.service';
import { FieldError } from '../shared/field-error';
import { passwordMatch } from './setup';

@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressBarModule, TranslocoPipe, FieldError],
  template: `
    <h2 mat-dialog-title>{{ 'auth.changePassword' | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content class="stack">
        <mat-form-field>
          <mat-label>{{ 'auth.oldPassword' | transloco }}</mat-label>
          <input matInput formControlName="old" type="password" autocomplete="current-password" />
          <mat-error><app-field-error [control]="form.controls.old" /></mat-error>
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
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button mat-flat-button type="submit" [disabled]="busy()">{{ 'common.save' | transloco }}</button>
      </mat-dialog-actions>
    </form>
  `,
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
