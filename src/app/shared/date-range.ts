import { Component, computed, inject, input, model, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { addDays, monthEnd, monthStart, parseDateStr, toDateStr, todayStr } from '../core/date.util';
import { ScreenService } from './screen.service';

export type RangePreset = 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear';

export function presetRange(p: RangePreset, today = todayStr()): { from: string; to: string } {
  switch (p) {
    case 'last7':
      return { from: addDays(today, -6), to: today };
    case 'last30':
      return { from: addDays(today, -29), to: today };
    case 'thisMonth':
      return { from: monthStart(today), to: monthEnd(today) };
    case 'lastMonth': {
      const prev = addDays(monthStart(today), -1);
      return { from: monthStart(prev), to: monthEnd(prev) };
    }
    case 'thisYear':
      return { from: today.slice(0, 4) + '-01-01', to: today.slice(0, 4) + '-12-31' };
  }
}

/**
 * Date range field with a calendar popup (Material date-range picker; full-screen on phones).
 * Values are 'YYYY-MM-DD' strings. Optional preset chips (Last 7 days, This month, …).
 * `rangeChange` fires once both ends are chosen.
 */
@Component({
  selector: 'app-date-range',
  imports: [MatFormFieldModule, MatInputModule, MatDatepickerModule, MatChipsModule, MatIconModule, MatButtonModule, TranslocoPipe],
  templateUrl: './date-range.html',
  styleUrl: './date-range.scss',
})
export class DateRange {
  readonly screen = inject(ScreenService);
  readonly from = model('');
  readonly to = model('');
  readonly presets = input(false);
  /** Latest selectable date (default: none). */
  readonly max = input<string | null>(null);
  readonly rangeChange = output<{ from: string; to: string }>();

  readonly presetList: RangePreset[] = ['last7', 'last30', 'thisMonth', 'lastMonth', 'thisYear'];
  readonly start = computed(() => (this.from() ? parseDateStr(this.from()) : null));
  readonly end = computed(() => (this.to() ? parseDateStr(this.to()) : null));
  readonly maxDate = computed(() => (this.max() ? parseDateStr(this.max()!) : null));
  readonly activePreset = computed(() => this.presetList.find((p) => {
    const r = presetRange(p);
    return r.from === this.from() && r.to === this.to();
  }) ?? null);

  onStart(d: Date | null): void {
    this.from.set(d ? toDateStr(d) : '');
    // a new start clears the end until it is picked again
    if (d && this.to() && toDateStr(d) > this.to()) this.to.set('');
  }

  onEnd(d: Date | null): void {
    this.to.set(d ? toDateStr(d) : '');
    if (this.from() && this.to()) this.rangeChange.emit({ from: this.from(), to: this.to() });
  }

  applyPreset(p: RangePreset): void {
    const r = presetRange(p);
    this.from.set(r.from);
    this.to.set(r.to);
    this.rangeChange.emit(r);
  }

  clear(): void {
    this.from.set('');
    this.to.set('');
    this.rangeChange.emit({ from: '', to: '' });
  }
}
