import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { BalanceService } from '../core/balance.service';
import { todayStr } from '../core/date.util';
import { Doc, Payment, PayMode, PaymentType } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { AmountPad, evalExpr, hasOp } from '../shared/amount-pad';
import { AppButton } from '../shared/button';
import { DateField } from '../shared/date-field';
import { InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';

const MODES: { value: PayMode; icon: string }[] = [
  { value: 'cash', icon: 'payments' },
  { value: 'upi', icon: 'qr_code_2' },
  { value: 'bank', icon: 'account_balance' },
];

/**
 * Full-screen "You got ₹" (farmer-in) / "You paid ₹" (driver-out) with a calculator keypad — khata style.
 * New: /owner/pay/new?type=farmer-in&personId=… · Edit: /owner/pay/:id
 */
@Component({
  selector: 'app-payment-page',
  imports: [AppButton, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressBarModule, TranslocoPipe, AmountPad, DateField, InrPipe],
  templateUrl: './payment-page.html',
  styleUrl: './payment-page.scss',
})
export class PaymentPage implements OnInit {
  /** Route param (edit) and query params (new). */
  readonly id = input<string>();
  readonly type = input<PaymentType>();
  readonly personId = input<string>();

  private people = inject(PeopleService);
  private rates = inject(RatesService);
  private sprays = inject(SprayService);
  private balances = inject(BalanceService);
  private ui = inject(UiService);
  private location = inject(Location);

  readonly modes = MODES;
  readonly existing = signal<Doc<Payment> | null>(null);
  readonly kind = signal<PaymentType>('farmer-in');
  readonly isIn = computed(() => this.kind() === 'farmer-in');
  readonly who = signal<{ id: string; name: string } | null>(null);
  readonly expr = signal('');
  readonly amount = computed(() => evalExpr(this.expr()));
  readonly showResult = computed(() => hasOp(this.expr()));
  readonly mode = signal<PayMode>('cash');
  readonly date = signal(todayStr());
  readonly note = signal('');
  readonly due = signal<number | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly closed = computed(() => {
    const p = this.existing();
    return !!p && p.seasonId !== this.rates.openSeason()?.id;
  });
  readonly canSave = computed(() => this.amount() >= 1 && !!this.who() && !!this.date() && !this.busy() && !this.closed());

  async ngOnInit(): Promise<void> {
    try {
      await this.rates.load();
      const id = this.id();
      if (id) {
        const p = await this.sprays.payment(id);
        if (!p) {
          this.ui.toast('common.notFound');
          this.location.back();
          return;
        }
        this.existing.set(p);
        this.kind.set(p.type);
        this.who.set({ id: p.personId, name: p.personName });
        this.expr.set(String(p.amount));
        this.mode.set(p.mode);
        this.date.set(p.date);
        this.note.set(p.note ?? '');
      } else {
        this.kind.set(this.type() === 'driver-out' ? 'driver-out' : 'farmer-in');
        const pid = this.personId();
        if (pid) {
          if (this.isIn()) {
            const f = await this.people.farmer(pid);
            if (f) this.who.set({ id: f.id, name: f.name });
          } else {
            const d = (await this.people.loadDrivers()).find((x) => x.id === pid);
            if (d) this.who.set({ id: d.id, name: d.name });
          }
        }
        if (!this.who()) {
          this.ui.toast('common.notFound');
          this.location.back();
          return;
        }
        void this.loadDue();
      }
    } catch (e) {
      this.ui.error(e, 'load');
    } finally {
      this.loading.set(false);
    }
  }

  /** Pending for this person (farmer: still to collect · driver: still to pay). */
  private async loadDue(): Promise<void> {
    const w = this.who();
    if (!w) return;
    try {
      const b = this.isIn() ? await this.balances.farmer(w.id) : await this.balances.driver(w.id);
      this.due.set(b.balance);
    } catch {
      /* offline: just don't show it */
    }
  }

  fillDue(): void {
    const d = this.due();
    if (d && d > 0) this.expr.set(String(d));
  }

  async save(): Promise<void> {
    const w = this.who();
    if (!this.canSave() || !w) return;
    const season = this.rates.openSeason();
    if (!season) {
      this.ui.toast('season.noneOpen');
      return;
    }
    const e = this.existing();
    this.busy.set(true);
    try {
      const r = await this.sprays.savePayment(
        {
          type: this.kind(),
          personId: w.id,
          personName: w.name,
          date: this.date(),
          seasonId: e?.seasonId ?? season.id,
          amount: this.amount(),
          mode: this.mode(),
          note: this.note().trim(),
        },
        e?.id,
      );
      this.ui.saved(r);
      this.location.back();
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.busy.set(false);
    }
  }

  async remove(): Promise<void> {
    const e = this.existing();
    if (!e || !(await this.ui.confirmDelete(e.personName))) return;
    try {
      await this.sprays.deletePayment(e.id);
      this.ui.toast('common.deleted');
      this.location.back();
    } catch (err) {
      this.ui.error(err);
    }
  }

  back(): void {
    this.location.back();
  }
}
