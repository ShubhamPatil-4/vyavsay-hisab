import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Location, NgTemplateOutlet } from '@angular/common';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Cursor } from '../core/db.service';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { BalanceService, FarmerBalance } from '../core/balance.service';
import { CalcService } from '../core/calc.service';
import { todayStr } from '../core/date.util';
import { Doc, Farmer, Payment, Plot, Spray } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { PageShell } from '../shared/page-shell';
import { GunthaPipe, InitialsPipe, InrPipe, ShortDatePipe, formatGuntha, formatInr } from '../shared/pipes';
import { shortDate } from '../core/date.util';
import { ScreenService } from '../shared/screen.service';
import { UiService } from '../shared/ui.service';
import { PersonForm } from './farmer-form';
import { PaymentForm, PaymentFormData } from './payment-form';
import { PlotForm, PlotFormData } from './plot-form';
import { LedgerRow, buildLedger } from './ledger';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { KpiCard, KpiGrid } from '../shared/kpi';
import { AppButton } from '../shared/button';

const LEDGER_PAGE = 30;

@Component({
  selector: 'app-farmer-detail',
  imports: [AppButton, RouterLink, NgTemplateOutlet, MatButtonModule, MatIconModule, MatTabsModule, MatMenuModule, MatProgressBarModule, TranslocoPipe, PageShell, InitialsPipe, InrPipe, GunthaPipe, ShortDatePipe, ResponsiveTable, KpiCard, KpiGrid],
  templateUrl: './farmer-detail.html',
  styleUrl: './farmer-detail.scss',
})
export class FarmerDetail implements OnInit {
  readonly id = input.required<string>();
  readonly screen = inject(ScreenService);
  private people = inject(PeopleService);
  private balSvc = inject(BalanceService);
  private sprays = inject(SprayService);
  private calc = inject(CalcService);
  private rates = inject(RatesService);
  private ui = inject(UiService);
  private router = inject(Router);
  private t = inject(TranslocoService);
  private location = inject(Location);

  readonly farmer = signal<Doc<Farmer> | null>(null);
  readonly bal = signal<FarmerBalance>({ total: 0, received: 0, balance: 0, sprays: 0 });
  readonly plots = signal<Doc<Plot>[]>([]);
  readonly planned = signal<Doc<Spray>[]>([]);
  readonly loading = signal(true);
  readonly today = todayStr();

  // ledger sources
  private doneSprays = signal<Doc<Spray>[]>([]);
  readonly payments = signal<Doc<Payment>[]>([]);
  private sLast: Cursor | null = null;
  private pLast: Cursor | null = null;
  readonly sMore = signal(false);
  readonly pMore = signal(false);

  readonly ledger = computed<LedgerRow[]>(() =>
    buildLedger(
      this.doneSprays(),
      this.payments(),
      this.bal().balance,
      this.sMore() ? (this.doneSprays().at(-1)?.date ?? null) : null,
      this.pMore() ? (this.payments().at(-1)?.date ?? null) : null,
    ),
  );
  readonly ledgerMore = computed(() => this.sMore() || this.pMore());

  /** Khata ledger in the shared table: newest first, running balance. */
  readonly ledgerCols: Col<LedgerRow>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    {
      key: 'entry',
      label: 'ledger.entry',
      primary: true,
      value: (r) =>
        r.kind === 'spray'
          ? `${r.plot} · ${formatGuntha(r.guntha)} ${this.t.translate('plot.guntha')}`
          : `${this.t.translate('payment.payment')}${r.payment?.mode ? ' · ' + this.t.translate('payment.modes.' + r.payment.mode) : ''}`,
    },
    { key: 'medicine', label: 'ledger.details' },
    { key: 'gave', label: 'spray.youGave', align: 'end', value: (r) => (r.gave ? formatInr(r.gave) : ''), cls: () => 'gave' },
    { key: 'got', label: 'spray.youGot', align: 'end', value: (r) => (r.got ? formatInr(r.got) : ''), cls: () => 'got' },
    { key: 'balance', label: 'ledger.balance', type: 'inr', cls: (r) => (r.balance > 0 ? 'gave' : 'got') },
  ];

  readonly payCols: Col<Doc<Payment>>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    { key: 'amount', label: 'common.amount', type: 'inr', primary: true, cls: () => 'got' },
    { key: 'mode', label: 'payment.mode', type: 'key', keyPrefix: 'payment.modes.' },
    { key: 'note', label: 'common.note' },
  ];

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const id = this.id();
      const [f, b, plots, planned, s, p] = await Promise.all([
        this.people.farmer(id),
        this.balSvc.farmer(id),
        this.people.plots(id),
        this.sprays.plannedForFarmer(id),
        this.sprays.spraysPage({ farmerId: id, status: 'done' }, null, LEDGER_PAGE),
        this.sprays.paymentsPage({ type: 'farmer-in', personId: id }, null, LEDGER_PAGE),
      ]);
      if (!f) {
        this.ui.toast('common.notFound');
        await this.router.navigateByUrl('/owner/farmers');
        return;
      }
      this.farmer.set(f);
      this.bal.set(b);
      this.plots.set(plots);
      this.planned.set(planned);
      this.doneSprays.set(s.rows);
      this.sLast = s.last;
      this.sMore.set(s.hasMore);
      this.payments.set(p.rows);
      this.pLast = p.last;
      this.pMore.set(p.hasMore);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async moreLedger(): Promise<void> {
    const id = this.id();
    this.loading.set(true);
    try {
      if (this.sMore()) {
        const s = await this.sprays.spraysPage({ farmerId: id, status: 'done' }, this.sLast, LEDGER_PAGE);
        this.doneSprays.update((r) => [...r, ...s.rows]);
        this.sLast = s.last;
        this.sMore.set(s.hasMore);
      }
      if (this.pMore()) {
        const p = await this.sprays.paymentsPage({ type: 'farmer-in', personId: id }, this.pLast, LEDGER_PAGE);
        this.payments.update((r) => [...r, ...p.rows]);
        this.pLast = p.last;
        this.pMore.set(p.hasMore);
      }
    } finally {
      this.loading.set(false);
    }
  }

  back(): void {
    this.location.back();
  }

  plotGuntha(p: Plot): number {
    return this.calc.calc(p, this.rates.rates()).guntha;
  }

  overdue(p: Plot): boolean {
    return !!p.nextDue && p.nextDue <= this.today;
  }

  // ---------- actions ----------
  youGave(plotId?: string): void {
    void this.router.navigate(['/owner/spray/new'], { queryParams: { farmerId: this.id(), plotId: plotId ?? null } });
  }

  async youGot(payment?: Doc<Payment>): Promise<void> {
    const f = this.farmer();
    if (!f) return;
    // Phone: full-screen keypad page (khata style); it reloads this page on the way back.
    if (this.screen.isPhone()) {
      if (payment) void this.router.navigate(['/owner/pay', payment.id]);
      else void this.router.navigate(['/owner/pay/new'], { queryParams: { type: 'farmer-in', personId: f.id } });
      return;
    }
    const ok = await this.ui.open<PaymentForm, PaymentFormData, boolean>(PaymentForm, {
      type: 'farmer-in',
      personId: f.id,
      personName: f.name,
      payment,
      amount: this.bal().balance,
    });
    if (ok) await this.load();
  }

  async editFarmer(): Promise<void> {
    const f = this.farmer();
    if (f && (await this.ui.open(PersonForm, { kind: 'farmer', person: f }))) await this.load();
  }

  async deleteFarmer(): Promise<void> {
    const f = this.farmer();
    if (!f) return;
    if (await this.people.hasRecords('farmer', f.id)) {
      this.ui.toast('farmer.hasRecords');
      return;
    }
    if (!(await this.ui.confirmDelete(f.name))) return;
    try {
      await this.people.deleteFarmer(f.id);
      this.ui.toast('common.deleted');
      await this.router.navigateByUrl('/owner/farmers');
    } catch (e) {
      this.ui.error(e);
    }
  }

  async plotForm(plot?: Doc<Plot>): Promise<void> {
    const ok = await this.ui.open<PlotForm, PlotFormData, boolean>(PlotForm, { farmerId: this.id(), plot });
    if (ok) this.plots.set(await this.people.plots(this.id()));
  }

  async deletePlot(p: Doc<Plot>): Promise<void> {
    if (!(await this.ui.confirmDelete(p.name))) return;
    try {
      await this.people.deletePlot(p.id);
      this.ui.toast('common.deleted');
      this.plots.set(await this.people.plots(this.id()));
    } catch (e) {
      this.ui.error(e);
    }
  }

  openRow(r: LedgerRow): void {
    if (r.spray) void this.router.navigate(['/owner/spray', r.spray.id]);
    else if (r.payment) void this.youGot(r.payment);
  }

  // ---------- WhatsApp bill (always Marathi) ----------
  async billText(): Promise<string> {
    await firstValueFrom(this.t.load('mr'));
    const tr = (k: string, p?: Record<string, unknown>) => this.t.translate(k, p, 'mr');
    const f = this.farmer()!;
    const b = this.bal();
    const app = this.rates.app();
    const season = this.rates.openSeason();
    const sprays = this.ledger()
      .filter((r) => r.kind === 'spray' && (!season || r.date >= season.start))
      .reverse();
    const lines = [
      `*${app?.businessName || tr('app.name')}*`,
      tr('bill.title', { name: f.name, village: f.village }),
      '',
      ...sprays.map((r) => `${shortDate(r.date)} · ${r.plot} · ${formatGuntha(r.guntha)} ${tr('plot.guntha')} · ${formatInr(r.gave)}`),
      '',
      `${tr('bill.total')}: ${formatInr(b.total)}`,
      `${tr('bill.received')}: ${formatInr(b.received)}`,
      `*${tr('bill.balance')}: ${formatInr(b.balance)}*`,
    ];
    if (app?.upiId) lines.push('', `${tr('bill.upi')}: ${app.upiId}`);
    lines.push('', tr('bill.thanks'));
    return lines.join('\n');
  }

  /** UPI QR for the pending amount (scan on the spot, or share on WhatsApp). */
  async showQr(text?: string): Promise<void> {
    const f = this.farmer();
    const app = this.rates.app();
    if (!f) return;
    if (!app?.upiId) {
      this.ui.toast('upi.noId');
      return;
    }
    const { UpiQr } = await import('../shared/upi-qr');
    await this.ui.open(UpiQr, {
      upiId: app.upiId,
      payee: app.businessName || this.t.translate('app.name'),
      farmerName: f.name,
      mobile: f.mobile,
      amount: Math.max(0, this.bal().balance),
      text: text ?? (await this.billText()),
    });
  }

  async copyBill(): Promise<void> {
    const text = await this.billText();
    try {
      await navigator.clipboard.writeText(text);
      this.ui.toast('bill.copied');
    } catch {
      window.prompt('', text);
    }
  }

  /** Pending > 0 and a UPI id in Settings → share the bill WITH a UPI QR picture; otherwise text only. */
  async sendWhatsApp(): Promise<void> {
    const text = await this.billText();
    if (this.rates.app()?.upiId && this.bal().balance > 0) return this.showQr(text);
    const m = this.farmer()?.mobile;
    const url = `https://wa.me/${m ? '91' + m : ''}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener');
  }
}
