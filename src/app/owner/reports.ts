import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BalanceService, Totals } from '../core/balance.service';
import { monthEnd, shortDate, todayStr } from '../core/date.util';
import { ExportService } from '../core/export.service';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { DateRange } from '../shared/date-range';
import { GunthaPipe, InrPipe, formatGuntha, formatInr } from '../shared/pipes';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { UiService } from '../shared/ui.service';
import { KpiCard, KpiGrid } from '../shared/kpi';

interface MonthRow {
  id: string;
  month: string;
  sprays: number;
  guntha: number;
  income: number;
  driverCost: number;
  profit: number;
  received: number;
}

interface DriverRow {
  id: string;
  name: string;
  sprays: number;
  guntha: number;
  earned: number;
  paid: number;
  balance: number;
}

type Period = 'season' | 'thisYear' | 'lastYear' | 'custom';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EMPTY: Totals = { sprays: 0, guntha: 0, amount: 0, driverAmount: 0, profit: 0, received: 0, paidDrivers: 0 };

/** Monthly summary table (1 aggregation per month) + per-driver summary; Excel / PDF / print. No chart on this page. */
@Component({
  selector: 'app-reports',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    TranslocoPipe,
    DateRange,
    ResponsiveTable,
    KpiCard,
    KpiGrid,
    InrPipe,
    GunthaPipe,
  ],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class Reports implements OnInit {
  readonly rates = inject(RatesService);
  private balance = inject(BalanceService);
  private people = inject(PeopleService);
  private exporter = inject(ExportService);
  private ui = inject(UiService);
  private t = inject(TranslocoService);
  private router = inject(Router);

  readonly today = todayStr();
  readonly period = signal<Period>('thisYear');
  readonly from = signal('');
  readonly to = signal('');
  readonly totals = signal<Totals>(EMPTY);
  readonly months = signal<MonthRow[]>([]);
  readonly drivers = signal<DriverRow[]>([]);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  readonly range = computed(() => {
    const y = Number(this.today.slice(0, 4));
    const s = this.rates.openSeason();
    switch (this.period()) {
      case 'season':
        return s ? { from: s.start, to: s.end ?? this.today } : { from: `${y}-01-01`, to: this.today };
      case 'thisYear':
        return { from: `${y}-01-01`, to: `${y}-12-31` };
      case 'lastYear':
        return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
      default:
        return { from: this.from() || `${y}-01-01`, to: this.to() || this.today };
    }
  });
  readonly rangeLabel = computed(() => `${shortDate(this.range().from)} – ${shortDate(this.range().to)}`);

  readonly margin = computed(() => (this.totals().amount > 0 ? Math.round((this.totals().profit / this.totals().amount) * 100) : 0));
  readonly collected = computed(() => (this.totals().amount > 0 ? Math.round((this.totals().received / this.totals().amount) * 100) : 0));
  readonly best = computed<MonthRow | null>(() => [...this.months()].sort((a, b) => b.income - a.income)[0] ?? null);

  readonly totalRow = computed<MonthRow | null>(() => {
    const m = this.months();
    if (!m.length) return null;
    const sum = (k: keyof MonthRow) => m.reduce((a, r) => a + (r[k] as number), 0);
    return {
      id: '__total',
      month: this.t.translate('report.total'),
      sprays: sum('sprays'),
      guntha: Math.round(sum('guntha') * 100) / 100,
      income: sum('income'),
      driverCost: sum('driverCost'),
      profit: sum('profit'),
      received: sum('received'),
    };
  });

  readonly driverTotal = computed<DriverRow | null>(() => {
    const d = this.drivers();
    if (!d.length) return null;
    const sum = (k: keyof DriverRow) => d.reduce((a, r) => a + (r[k] as number), 0);
    return {
      id: '__total',
      name: this.t.translate('report.total'),
      sprays: sum('sprays'),
      guntha: Math.round(sum('guntha') * 100) / 100,
      earned: sum('earned'),
      paid: sum('paid'),
      balance: sum('balance'),
    };
  });

  readonly monthCols: Col<MonthRow>[] = [
    { key: 'month', label: 'report.month', primary: true },
    { key: 'sprays', label: 'dash.spraysDone', type: 'num' },
    { key: 'guntha', label: 'plot.guntha', type: 'guntha' },
    { key: 'income', label: 'report.income', type: 'inr' },
    { key: 'driverCost', label: 'report.driverCost', type: 'inr' },
    { key: 'profit', label: 'dash.profit', type: 'inr', cls: () => 'got' },
    { key: 'received', label: 'dash.received', type: 'inr' },
  ];
  readonly driverCols: Col<DriverRow>[] = [
    { key: 'name', label: 'common.name', primary: true },
    { key: 'sprays', label: 'dash.spraysDone', type: 'num' },
    { key: 'guntha', label: 'plot.guntha', type: 'guntha' },
    { key: 'earned', label: 'driver.earned', type: 'inr' },
    { key: 'paid', label: 'driver.paid', type: 'inr' },
    { key: 'balance', label: 'driver.toPay', type: 'inr', cls: (r) => (r.balance > 0 ? 'gave' : '') },
  ];

  async ngOnInit(): Promise<void> {
    await this.rates.load();
    if (this.rates.openSeason()) this.period.set('season');
    await this.load();
  }

  async setPeriod(p: Period): Promise<void> {
    this.period.set(p);
    if (p !== 'custom' || (this.from() && this.to())) await this.load();
  }

  async onRange(r: { from: string; to: string }): Promise<void> {
    if (r.from && r.to) await this.load();
  }

  openDriver(d: DriverRow): void {
    if (d.id !== '__total') void this.router.navigate(['/owner/drivers', d.id]);
  }

  /** Totals (3 aggregations) + one aggregation set per month + per driver. */
  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const { from, to } = this.range();
      const buckets: { from: string; to: string; label: string }[] = [];
      let cur = from.slice(0, 7) + '-01';
      const multiYear = from.slice(0, 4) !== to.slice(0, 4);
      while (cur <= to && buckets.length < 36) {
        const end = monthEnd(cur);
        const m = MONTHS[Number(cur.slice(5, 7)) - 1];
        buckets.push({ from: cur < from ? from : cur, to: end > to ? to : end, label: multiYear ? `${m} ${cur.slice(2, 4)}` : m });
        const [y, mo] = cur.split('-').map(Number);
        cur = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`;
      }
      const [tot, rows, ds] = await Promise.all([
        this.balance.totals(from, to),
        Promise.all(
          buckets.map(async (b) => {
            const x = await this.balance.totals(b.from, b.to);
            return { id: b.from, month: b.label, sprays: x.sprays, guntha: x.guntha, income: x.amount, driverCost: x.driverAmount, profit: x.profit, received: x.received };
          }),
        ),
        this.people.loadDrivers(),
      ]);
      this.totals.set(tot);
      this.months.set(rows);
      this.drivers.set(
        await Promise.all(
          ds.map(async (d) => {
            const b = await this.balance.driver(d.id, from, to);
            return { id: d.id, name: d.name, sprays: b.sprays, guntha: b.guntha, earned: b.earned, paid: b.paid, balance: b.balance };
          }),
        ),
      );
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  private h(cols: Col[]): string[] {
    return cols.map((c) => this.t.translate(c.label));
  }

  private fileName(): string {
    return `spray-report-${this.range().from}_${this.range().to}`;
  }

  async excel(): Promise<void> {
    this.exporting.set(true);
    try {
      const m = this.h(this.monthCols);
      const d = this.h(this.driverCols);
      const asRows = <T>(cols: Col<T>[], heads: string[], list: T[]) =>
        list.map((r) => Object.fromEntries(cols.map((c, i) => [heads[i], (r as unknown as Record<string, unknown>)[c.key]])));
      await this.exporter.xlsx(
        [
          { name: this.t.translate('report.monthly'), rows: asRows(this.monthCols, m, [...this.months(), ...(this.totalRow() ? [this.totalRow()!] : [])]) },
          { name: this.t.translate('report.perDriver'), rows: asRows(this.driverCols, d, [...this.drivers(), ...(this.driverTotal() ? [this.driverTotal()!] : [])]) },
        ],
        this.fileName(),
      );
    } finally {
      this.exporting.set(false);
    }
  }

  async pdf(): Promise<void> {
    this.exporting.set(true);
    try {
      const t = this.totalRow();
      await this.exporter.pdf(
        `${this.rates.app()?.businessName || this.t.translate('app.name')} – ${this.t.translate('report.monthly')}`,
        this.rangeLabel(),
        this.h(this.monthCols),
        this.months().map((r) => [r.month, r.sprays, formatGuntha(r.guntha), formatInr(r.income), formatInr(r.driverCost), formatInr(r.profit), formatInr(r.received)]),
        this.fileName(),
        t ? [t.month, t.sprays, formatGuntha(t.guntha), formatInr(t.income), formatInr(t.driverCost), formatInr(t.profit), formatInr(t.received)] : undefined,
      );
    } finally {
      this.exporting.set(false);
    }
  }

  print(): void {
    window.print();
  }
}
