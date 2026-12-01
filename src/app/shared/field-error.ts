import { Component, input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';

export type ErrKind = 'mobile' | 'username' | 'password' | 'number' | 'text';

/** Translated validation message for a control (use inside <mat-error>). */
@Component({
  selector: 'app-field-error',
  imports: [TranslocoPipe],
  template: `{{ key | transloco: params }}`,
})
export class FieldError {
  readonly control = input.required<AbstractControl>();
  readonly kind = input<ErrKind>('text');

  get key(): string {
    const e = this.control().errors ?? {};
    if (e['required']) return 'err.required';
    if (e['pattern']) return this.kind() === 'mobile' ? 'err.mobile' : this.kind() === 'username' ? 'err.username' : 'err.invalid';
    if (e['minlength']) return this.kind() === 'password' ? 'err.password' : 'err.tooShort';
    if (e['min']) return 'err.min';
    if (e['max']) return 'err.max';
    if (e['mismatch']) return 'err.passwordMismatch';
    if (e['maxlength']) return 'err.tooLong';
    return Object.keys(e).length ? 'err.invalid' : 'err.none';
  }

  get params(): Record<string, unknown> {
    const e = this.control().errors ?? {};
    return { min: e['min']?.min, max: e['max']?.max };
  }
}
