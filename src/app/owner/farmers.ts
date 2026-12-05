import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RatesService } from '../core/rates.service';
import { Subject, debounceTime, firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BalanceService } from '../core/balance.service';
import { Cursor, DbService } from '../core/db.service';
import { Doc, Farmer } from '../core/models';
import { PeopleService } from '../core/people.service';
import { InitialsPipe, InrPipe, formatInr } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { ScreenService } from '../shared/screen.service';
import { KpiCard, KpiGrid } from '../shared/kpi';
import { PaymentForm, PaymentFormData } from './payment-form';
import { AppButton } from '../shared/button';

type Filter = 'all' | 'due' | 'paid';
type Sort = 'name' | 'due';

@Component({
  selector: 'app-farmers',
  imports: [AppButton, 
    FormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatChipsModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    TranslocoPipe,
    InitialsPipe,
    InrPipe,
    KpiCard,
    KpiGrid,
  ],
  templateUrl: './farmers.html',
  styleUrl: './farmers.scss',
})
export class Farmers implements OnInit {
  readonly screen = inject(ScreenService);
  private people = inject(PeopleService);
  private bal = inject(BalanceService);
  private db = inject(DbService);
  private ui = inject(UiService);
  private router = inject(Router);
  private rates = inject(RatesService);
  private t = inject(TranslocoService);

  readonly rows = signal<Doc<Farmer>[]>([]);
  readonly balances = signal<Record<string, number>>({});
  readonly loading = signal(false);
  readonly hasMore = signal(false);
  readonly q = signal('');
  readonly filter = signal<Filter>('all');
  readonly sort = signal<Sort>('name');
  readonly totalFarmers = signal<number | null>(null);
  readonly pendingAll = signal<number | null>(null);
  readonly search$ = new Subject<string>();
  private last: Cursor | null = null;

  /** Loaded rows after filter chip + sort (client-side on the current page). */
  readonly view = computed(() => {
    const b = this.balances();
    let list = this.rows();
    if (this.filter() === 'due') list = list.filter((f) => (b[f.id] ?? 0) > 0);
    if (this.filter() === 'paid') list = list.filter((f) => b[f.id] !== undefined && b[f.id] <= 0);
    if (this.sort() === 'due') list = [...list].sort((x, y) => (b[y.id] ?? 0) - (b[x.id] ?? 0));
    return list;
  });
  readonly dueCount = computed(() => this.rows().filter((f) => (this.balances()[f.id] ?? 0) > 0).length);
  readonly paidCount = computed(() => this.rows().filter((f) => this.balances()[f.id] !== undefined && this.balances()[f.id] <= 0).length);

  constructor() {
    this.search$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe((v) => {
      this.q.set(v);
      void this.reload();
    });
  }

  ngOnInit(): void {
    void this.rates.load();
    void this.reload();
    void this.loadSummary();
  }

  /** 1 count aggregation + the all-time pending total. */
  private async loadSummary(): Promise<void> {
    try {
      const [c, p] = await Promise.all([this.db.sums(this.db.q('farmers'), [] as const), this.bal.pending()]);
      this.totalFarmers.set(c.count);
      this.pendingAll.set(p.fromFarmers);
    } catch {
      /* offline */
    }
  }

  async reload(): Promise<void> {
    this.loading.set(true);
    try {
      if (this.q().trim()) {
        this.rows.set(await this.people.searchFarmers(this.q()));
        this.hasMore.set(false);
      } else {
        const p = await this.people.farmersPage();
        this.rows.set(p.rows);
        this.last = p.last;
        this.hasMore.set(p.hasMore);
      }
      void this.loadBalances(this.rows());
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async loadMore(): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.people.farmersPage(this.last);
      this.rows.update((r) => [...r, ...p.rows]);
      this.last = p.last;
      this.hasMore.set(p.hasMore);
      void this.loadBalances(p.rows);
    } finally {
      this.loading.set(false);
    }
  }

  clearSearch(): void {
    this.search$.next('');
  }

  /** 2 aggregation queries per visible farmer (only the loaded page). */
  private async loadBalances(list: Doc<Farmer>[]): Promise<void> {
    const todo = list.filter((f) => this.balances()[f.id] === undefined);
    await Promise.all(
      todo.map(async (f) => {
        try {
          const b = await this.bal.farmer(f.id);
          this.balances.update((m) => ({ ...m, [f.id]: b.balance }));
        } catch {
          /* offline */
        }
      }),
    );
  }

  /** Full-page form (farmer + first plot → add spray). */
  add(): void {
    void this.router.navigate(['/owner/farmers/new']);
  }

  addSpray(f: Doc<Farmer>): void {
    void this.router.navigate(['/owner/spray/new'], { queryParams: { farmerId: f.id } });
  }

  async gotPayment(f: Doc<Farmer>): Promise<void> {
    const ok = await this.ui.open<PaymentForm, PaymentFormData, boolean>(PaymentForm, {
      type: 'farmer-in',
      personId: f.id,
      personName: f.name,
      amount: this.balances()[f.id] ?? 0,
    });
    if (ok) {
      const b = await this.bal.farmer(f.id);
      this.balances.update((m) => ({ ...m, [f.id]: b.balance }));
      void this.loadSummary();
    }
  }

  /** Owes money + UPI id set → UPI QR with a short Marathi message; otherwise just open the WhatsApp chat. */
  async whatsApp(f: Doc<Farmer>): Promise<void> {
    const due = this.balances()[f.id] ?? 0;
    const app = this.rates.app();
    if (!app?.upiId || due <= 0) {
      window.open(`https://wa.me/91${f.mobile}`, '_blank', 'noopener');
      return;
    }
    await firstValueFrom(this.t.load('mr'));
    const text = this.t.translate('upi.msg', { name: f.name, amount: formatInr(due), upi: app.upiId }, 'mr');
    const { UpiQr } = await import('../shared/upi-qr');
    await this.ui.open(UpiQr, {
      upiId: app.upiId,
      payee: app.businessName || this.t.translate('app.name'),
      farmerName: f.name,
      mobile: f.mobile,
      amount: due,
      text,
    });
  }
}
