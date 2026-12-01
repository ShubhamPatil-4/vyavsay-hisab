import { Injectable } from '@angular/core';
import { MatDateFormats, NativeDateAdapter } from '@angular/material/core';

/** Native adapter that reads typed dates as Indian DD/MM/YYYY (the default would read MM/DD). */
@Injectable()
export class InDateAdapter extends NativeDateAdapter {
  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (typeof value === 'string') {
      const m = value.trim().match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2}|\d{4})$/);
      if (m) {
        const d = Number(m[1]);
        const mo = Number(m[2]) - 1;
        let y = Number(m[3]);
        if (y < 100) y += 2000;
        const dt = new Date(y, mo, d);
        return dt.getMonth() === mo && dt.getDate() === d ? dt : this.invalid();
      }
      if (!value.trim()) return null;
    }
    return super.parse(value, parseFormat);
  }
}

/** Input shows 01/11/2026; calendar header shows month names in the active language. */
export const IN_DATE_FORMATS: MatDateFormats = {
  parse: { dateInput: null },
  display: {
    dateInput: { day: '2-digit', month: '2-digit', year: 'numeric' },
    monthLabel: { month: 'short' },
    monthYearLabel: { year: 'numeric', month: 'long' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  },
};
