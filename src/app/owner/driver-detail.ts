import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Cursor } from '../core/db.service';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoPipe } from '@jsverse/transloco';
import { BalanceService, DriverBalance } from '../core/balance.service';
import { monthStart, todayStr, weekStart } from '../core/date.util';
import { Doc, Driver, Payment, Spray } from '../core/models';
import { PeopleService } from '../core/people.service';
import { SprayService } from '../core/spray.service';
import { PageShell } from '../shared/page-shell';
import { GunthaPipe, InrPipe } from '../shared/pipes';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { UiService } from '../shared/ui.service';
import { UsersService } from '../core/users.service';
import { KpiCard, KpiGrid } from '../shared/kpi';
import { PersonForm } from './farmer-form';
import { PaymentForm, PaymentFormData } from './payment-form';
import { AppButton } from '../shared/button';

type Period = 'week' | 'month' | 'all';

/** Driver: sprays done, guntha, earned, paid, balance (this week / month / all time), sprays and payments. */
@Component({
  selector: 'app-driver-detail',
  imports: [AppButton, MatButtonModule, MatButtonToggleModule, MatIconModule, MatMenuModule, TranslocoPipe, PageShell, InrPipe, GunthaPipe, ResponsiveTable, KpiCard, KpiGrid],
  templateUrl: './driver-detail.html',
  styleUrl: './driver-detail.scss',
})
export class DriverDetail implements OnInit {
  readonly id = input.required<string>();
  private people = inject(PeopleService);
  private balance = inject(BalanceService);
  private spraySvc = inject(SprayService);
  private ui = inject(UiService);
  /** Delete driver is admin-only (also enforced by firestore.rules). */
  readonly users = inject(UsersService);
  private router = inject(Router);

  readonly driver = signal<Doc<Driver> | null>(null);
  readonly period = signal<Period>('month');
  readonly stats = signal<DriverBalance>({ sprays: 0, guntha: 0, earned: 0, paid: 0, balance: 0 });
  readonly allBal = signal(0);
  readonly sprays = signal<Doc<Spray>[]>([]);
  readonly payments = signal<Doc<Payment>[]>([]);
  readonly sMore = signal(false);
  readonly loading = signal(true);
  private sLast: Cursor | null = null;
  readonly from = computed(() => (this.period() === 'week' ? weekStart() : this.period() === 'month' ? monthStart() : undefined));

  readonly sprayCols: Col<Doc<Spray>>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    { key: 'farmerName', label: 'spray.farmer', primary: true },
    { key: 'village', label: 'farmer.village' },
    { key: 'plotName', label: 'spray.plot' },
    { key: 'guntha', label: 'plot.guntha', type: 'guntha' },
    { key: 'driverAmount', label: 'driver.earned', type: 'inr' },
    { key: 'status', label: 'spray.status', type: 'key', keyPrefix: 'spray.statuses.' },
  ];
  readonly payCols: Col<Doc<Payment>>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    { key: 'amount', label: 'common.amount', type: 'inr', primary: true, cls: () => 'got' },
    { key: 'mode', label: 'payment.mode', type: 'key', keyPrefix: 'payment.modes.' },
    { key: 'note', label: 'common.note' },
  ];

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const d = await this.people.driver(this.id());
      if (!d) {
        this.ui.toast('common.notFound');
        await this.router.navigateByUrl('/owner/drivers');
        return;
      }
      this.driver.set(d);
      const [all, p] = await Promise.all([
        this.balance.driver(d.id),
        this.spraySvc.paymentsPage({ type: 'driver-out', personId: d.id }, null, 50),
        this.loadStats(),
        this.loadSprays(),
      ]);
      this.allBal.set(all.balance);
      this.payments.set(p.rows);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async setPeriod(p: Period): Promise<void> {
    this.period.set(p);
    await Promise.all([this.loadStats(), this.loadSprays()]);
  }

  private async loadStats(): Promise<void> {
    this.stats.set(await this.balance.driver(this.id(), this.from(), this.period() === 'all' ? undefined : todayStr()));
  }

  async loadSprays(more = false): Promise<void> {
    const p = await this.spraySvc.spraysPage({ driverId: this.id(), from: this.from() }, more ? this.sLast : null);
    this.sprays.update((r) => (more ? [...r, ...p.rows] : p.rows));
    this.sLast = p.last;
    this.sMore.set(p.hasMore);
  }

  openSpray(s: Doc<Spray>): void {
    void this.router.navigate(['/owner/spray', s.id]);
  }

  async pay(payment?: Doc<Payment>): Promise<void> {
    const d = this.driver();
    if (!d) return;
    const ok = await this.ui.open<PaymentForm, PaymentFormData, boolean>(PaymentForm, {
      type: 'driver-out',
      personId: d.id,
      personName: d.name,
      payment,
      amount: this.allBal(),
    });
    if (ok) await this.load();
  }

  async edit(): Promise<void> {
    if (await this.ui.open(PersonForm, { kind: 'driver', person: this.driver() })) await this.load();
  }

  async remove(): Promise<void> {
    const d = this.driver();
    if (!d) return;
    if (!this.users.isAdmin()) {
      this.ui.toast('users.adminOnly');
      return;
    }
    if (await this.people.hasRecords('driver', d.id)) {
      this.ui.toast('driver.hasRecords');
      return;
    }
    if (!(await this.ui.confirmDelete(d.name))) return;
    try {
      await this.people.deleteDriver(d.id);
      this.ui.toast('common.deleted');
      await this.router.navigateByUrl('/owner/drivers');
    } catch (e) {
      this.ui.error(e);
    }
  }
}
