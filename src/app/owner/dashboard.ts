import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../core/auth.service';
import { BalanceService, Totals } from '../core/balance.service';
import { DbService, limit, orderBy, where } from '../core/db.service';
import { addDays, monthEnd, monthStart, todayStr } from '../core/date.util';
import { Doc, Payment, Plot, Spray } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { DateRange } from '../shared/date-range';
import { GunthaPipe, InitialsPipe, InrPipe, ShortDatePipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { MonthChart, MonthPoint } from './month-chart';
import { KpiCard, KpiGrid } from '../shared/kpi';

type Period = 'today' | 'month' | 'season' | 'custom';

interface DueItem {
  key: string;
  date: string;
  farmerId: string;
  farmerName: string;
  plotId: string;
  plotName: string;
  spray?: Doc<Spray>;
}

interface Activity {
  key: string;
  kind: 'spray' | 'farmer-in' | 'driver-out';
  date: string;
  title: string;
  plot?: string;
  guntha?: number;
  mode?: string;
  amount: number;
  link: unknown[];
  t: number;
}

const EMPTY: Totals = { sprays: 0, guntha: 0, amount: 0, driverAmount: 0, profit: 0, received: 0, paidDrivers: 0 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatProgressBarModule,
    MatTooltipModule,
    TranslocoPipe,
    DateRange,
    GunthaPipe,
    InrPipe,
    ShortDatePipe,
    InitialsPipe,
    MonthChart,
    KpiCard,
    KpiGrid,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  readonly rates = inject(RatesService);
  readonly auth = inject(AuthService);
  private balance = inject(BalanceService);
  private sprays = inject(SprayService);
  private people = inject(PeopleService);
  private db = inject(DbService);
  private ui = inject(UiService);
  private router = inject(Router);

  /** Quick actions — the owner's daily tasks are 1 tap from Home. */
  readonly quick = [
    { path: '/owner/spray/new', icon: 'water_drop', color: 'red', title: 'quick.addSpray', desc: 'quick.addSprayDesc' },
    { path: '/owner/payments', icon: 'payments', color: 'green', title: 'quick.payments', desc: 'quick.paymentsDesc' },
    { path: '/owner/farmers', icon: 'groups', color: 'blue', title: 'quick.farmers', desc: 'quick.farmersDesc' },
    { path: '/owner/sprays', icon: 'event_note', color: 'teal', title: 'quick.sprays', desc: 'quick.spraysDesc' },
    { path: '/owner/drivers', icon: 'agriculture', color: 'purple', title: 'quick.drivers', desc: 'quick.driversDesc' },
    { path: '/owner/reports', icon: 'bar_chart', color: 'orange', title: 'quick.reports', desc: 'quick.reportsDesc' },
    { path: '/owner/calculator', icon: 'calculate', color: 'blue', title: 'quick.calculator', desc: 'quick.calculatorDesc' },
  ];

  readonly today = todayStr();
  readonly period = signal<Period>('month');
  readonly from = signal(monthStart());
  readonly to = signal(monthEnd());
  readonly totals = signal<Totals>(EMPTY);
  readonly pending = signal({ fromFarmers: 0, toDrivers: 0 });
  readonly due = signal<DueItem[]>([]);
  readonly months = signal<MonthPoint[]>([]);
  readonly recent = signal<Activity[]>([]);
  readonly loading = signal(false);

  readonly margin = computed(() => {
    const t = this.totals();
    return t.amount > 0 ? Math.round((t.profit / t.amount) * 100) : 0;
  });
  /** Money received in the period ÷ billed in the period (capped at 100 % for the bar). */
  readonly collection = computed(() => {
    const t = this.totals();
    const pct = t.amount > 0 ? Math.round((t.received / t.amount) * 100) : 0;
    return { pct, bar: Math.min(100, pct) };
  });
  readonly overdueCount = computed(() => this.due().filter((d) => d.date < this.today).length);

  readonly range = computed(() => {
    const t = this.today;
    switch (this.period()) {
      case 'today':
        return { from: t, to: t };
      case 'month':
        return { from: monthStart(t), to: monthEnd(t) };
      case 'season': {
        const s = this.rates.openSeason();
        return { from: s?.start ?? t, to: s?.end ?? t };
      }
      default:
        return { from: this.from(), to: this.to() };
    }
  });

  async ngOnInit(): Promise<void> {
    await this.rates.load();
    await Promise.all([this.loadTotals(), this.loadPending(), this.loadDue(), this.loadMonths(), this.loadRecent()]);
  }

  async setPeriod(p: Period): Promise<void> {
    this.period.set(p);
    if (p !== 'custom' || (this.from() && this.to())) await this.loadTotals();
  }

  /** Custom range picked (calendar or preset chip) → reload totals right away. */
  async onRange(r: { from: string; to: string }): Promise<void> {
    if (r.from && r.to) await this.loadTotals();
  }

  async loadTotals(): Promise<void> {
    this.loading.set(true);
    try {
      const r = this.range();
      this.totals.set(await this.balance.totals(r.from, r.to));
    } catch (e) {
      this.ui.error(e, 'load');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadPending(): Promise<void> {
    try {
      this.pending.set(await this.balance.pending());
    } catch {
      /* offline */
    }
  }

  /** Last 6 months, one aggregation each. */
  private async loadMonths(): Promise<void> {
    try {
      const starts: string[] = [];
      let cur = monthStart(this.today);
      for (let i = 0; i < 6; i++) {
        starts.unshift(cur);
        cur = monthStart(addDays(cur, -1));
      }
      const pts = await Promise.all(
        starts.map(async (s) => {
          const x = await this.balance.sprayTotals(s, monthEnd(s));
          return { key: s, label: MONTHS[Number(s.slice(5, 7)) - 1], ...x };
        }),
      );
      this.months.set(pts);
    } catch (e) {
      console.warn('months', e);
    }
  }

  /** Latest 6 done sprays + 6 payments (2 small queries), merged newest first. */
  private async loadRecent(): Promise<void> {
    try {
      const [s, p] = await Promise.all([
        this.db.list<Spray>(this.db.q('sprays', where('status', '==', 'done'), orderBy('date', 'desc'), limit(6))),
        this.db.list<Payment>(this.db.q('payments', orderBy('date', 'desc'), limit(6))),
      ]);
      const t = (x: { createdAt?: { toMillis?: () => number } | null }) => x.createdAt?.toMillis?.() ?? 0;
      const items: Activity[] = [
        ...s.map((x) => ({
          key: 's' + x.id,
          kind: 'spray' as const,
          date: x.date,
          title: x.farmerName,
          plot: x.plotName,
          guntha: x.guntha,
          amount: x.amount,
          link: ['/owner/spray', x.id],
          t: t(x),
        })),
        ...p.map((x) => ({
          key: 'p' + x.id,
          kind: x.type,
          date: x.date,
          title: x.personName,
          mode: x.mode,
          amount: x.amount,
          link: x.type === 'farmer-in' ? ['/owner/farmers', x.personId] : ['/owner/drivers', x.personId],
          t: t(x),
        })),
      ];
      items.sort((a, b) => (a.date === b.date ? b.t - a.t : a.date < b.date ? 1 : -1));
      this.recent.set(items.slice(0, 7));
    } catch (e) {
      console.warn('recent', e);
    }
  }

  /** Planned sprays dated ≤ today + plots whose lastSpray + repeatDays ≤ today (deduplicated by plot). */
  async loadDue(): Promise<void> {
    try {
      const [planned, plots] = await Promise.all([this.sprays.plannedDue(this.today), this.people.duePlots(this.today)]);
      const items = new Map<string, DueItem>();
      for (const s of planned) {
        items.set(s.plotId, { key: 's' + s.id, date: s.date, farmerId: s.farmerId, farmerName: s.farmerName, plotId: s.plotId, plotName: s.plotName, spray: s });
      }
      const needNames = plots.filter((p) => !items.has(p.id));
      const farmers = new Map<string, string>();
      await Promise.all(
        [...new Set(needNames.map((p) => p.farmerId))].map(async (id) => {
          const f = await this.people.farmer(id);
          if (f) farmers.set(id, f.name);
        }),
      );
      for (const p of needNames as Doc<Plot>[]) {
        items.set(p.id, { key: 'p' + p.id, date: p.nextDue!, farmerId: p.farmerId, farmerName: farmers.get(p.farmerId) ?? '', plotId: p.id, plotName: p.name });
      }
      this.due.set([...items.values()].sort((a, b) => a.date.localeCompare(b.date)));
    } catch (e) {
      console.warn('due list', e);
    }
  }

  sprayNow(d: DueItem): void {
    if (d.spray) void this.router.navigate(['/owner/spray', d.spray.id]);
    else void this.router.navigate(['/owner/spray/new'], { queryParams: { farmerId: d.farmerId, plotId: d.plotId } });
  }

  async markDone(d: DueItem): Promise<void> {
    if (!d.spray) return;
    const ok = await this.ui.confirm({ title: 'spray.markDoneTitle', message: 'spray.markDoneMsg', params: { name: d.farmerName, plot: d.plotName }, ok: 'driver.done' });
    if (!ok) return;
    try {
      this.ui.saved(await this.sprays.markDone(d.spray));
      await Promise.all([this.loadTotals(), this.loadPending(), this.loadDue(), this.loadMonths(), this.loadRecent()]);
    } catch (e) {
      this.ui.error(e);
    }
  }
}
