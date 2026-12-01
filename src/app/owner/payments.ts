import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Cursor } from '../core/db.service';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { monthEnd, monthStart } from '../core/date.util';
import { Doc, Payment, PaymentType } from '../core/models';
import { SprayService } from '../core/spray.service';
import { DateRange } from '../shared/date-range';
import { PageShell } from '../shared/page-shell';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { UiService } from '../shared/ui.service';
import { PaymentForm, PaymentFormData } from './payment-form';
import { AppButton } from '../shared/button';

@Component({
  selector: 'app-payments',
  imports: [AppButton, MatFormFieldModule, MatSelectModule, MatIconModule, TranslocoPipe, DateRange, PageShell, ResponsiveTable],
  templateUrl: './payments.html',
  styleUrl: './payments.scss',
})
export class Payments {
  private sprays = inject(SprayService);
  private ui = inject(UiService);
  readonly from = signal(monthStart());
  readonly to = signal(monthEnd());
  readonly type = signal<PaymentType | ''>('');
  readonly rows = signal<Doc<Payment>[]>([]);
  readonly loading = signal(false);
  readonly hasMore = signal(false);
  private last: Cursor | null = null;

  readonly cols: Col<Doc<Payment>>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    { key: 'personName', label: 'common.name', primary: true },
    { key: 'type', label: 'payment.typeLabel', type: 'key', keyPrefix: 'payment.type.' },
    { key: 'mode', label: 'payment.mode', type: 'key', keyPrefix: 'payment.modes.' },
    { key: 'note', label: 'common.note' },
    { key: 'amount', label: 'common.amount', type: 'inr', cls: (p) => (p.type === 'farmer-in' ? 'got' : 'gave') },
  ];

  constructor() {
    effect(() => {
      this.from();
      this.to();
      this.type();
      untracked(() => void this.load());
    });
  }

  async load(more = false): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.sprays.paymentsPage({ from: this.from(), to: this.to(), type: this.type() }, more ? this.last : null);
      this.rows.update((r) => (more ? [...r, ...p.rows] : p.rows));
      this.last = p.last;
      this.hasMore.set(p.hasMore);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async add(type: PaymentType): Promise<void> {
    if (await this.ui.open<PaymentForm, PaymentFormData, boolean>(PaymentForm, { type })) await this.load();
  }

  async edit(p: Doc<Payment>): Promise<void> {
    if (await this.ui.open<PaymentForm, PaymentFormData, boolean>(PaymentForm, { payment: p })) await this.load();
  }
}
