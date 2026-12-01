import { Component, computed, inject, input, model } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { parseDateStr, toDateStr } from '../core/date.util';
import { ScreenService } from './screen.service';

/** Single date with calendar popup (full-screen on phones). Value is a 'YYYY-MM-DD' string. */
@Component({
  selector: 'app-date-field',
  imports: [MatFormFieldModule, MatInputModule, MatDatepickerModule, MatIconModule, TranslocoPipe],
  templateUrl: './date-field.html',
  styleUrl: './date-field.scss',
})
export class DateField {
  readonly screen = inject(ScreenService);
  readonly value = model('');
  readonly label = input('common.date');
  readonly disabled = input(false);
  readonly required = input(true);
  readonly showError = input(false);
  readonly date = computed(() => (this.value() ? parseDateStr(this.value()) : null));

  onChange(d: Date | null): void {
    this.value.set(d ? toDateStr(d) : '');
  }
}
