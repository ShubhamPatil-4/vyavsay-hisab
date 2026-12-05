import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { BalanceService, FarmerBalance } from '../core/balance.service';
import { shortDate } from '../core/date.util';
import { Doc, Farmer, Spray } from '../core/models';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { formatGuntha, formatInr } from '../shared/pipes';
import { UiService } from '../shared/ui.service';

/** Max sprays listed in one WhatsApp bill (current season). */
const BILL_SPRAYS = 60;

/**
 * The farmer's WhatsApp bill (always Marathi) + sending it — ONE place, used by the farmer list and the
 * farmer page. Something pending and a UPI id in Settings → the bill goes with a UPI QR picture.
 */
@Injectable({ providedIn: 'root' })
export class FarmerBill {
  private t = inject(TranslocoService);
  private rates = inject(RatesService);
  private balances = inject(BalanceService);
  private sprays = inject(SprayService);
  private ui = inject(UiService);

  /**
   * Bill text. Pass the balance / done sprays when the page already has them (no extra reads);
   * otherwise they are loaded (balance + this season's done sprays).
   */
  async text(f: Doc<Farmer>, bal?: FarmerBalance, done?: Doc<Spray>[]): Promise<string> {
    await Promise.all([firstValueFrom(this.t.load('mr')), this.rates.load()]);
    const tr = (k: string, p?: Record<string, unknown>) => this.t.translate(k, p, 'mr');
    const app = this.rates.app();
    const season = this.rates.openSeason();
    const [b, list] = await Promise.all([
      bal ?? this.balances.farmer(f.id),
      done ?? this.sprays.spraysPage({ farmerId: f.id, status: 'done', from: season?.start }, null, BILL_SPRAYS).then((p) => p.rows),
    ]);
    const rows = list
      .filter((s) => s.status === 'done' && (!season || s.date >= season.start))
      .sort((a, b2) => a.date.localeCompare(b2.date));
    const lines = [
      `*${app?.businessName || tr('app.name')}*`,
      tr('bill.title', { name: f.name, village: f.village }),
      '',
      ...rows.map((s) => `${shortDate(s.date)} · ${s.plotName} · ${formatGuntha(s.guntha)} ${tr('plot.guntha')} · ${formatInr(s.amount)}`),
      '',
      `${tr('bill.total')}: ${formatInr(b.total)}`,
      `${tr('bill.received')}: ${formatInr(b.received)}`,
      `*${tr('bill.balance')}: ${formatInr(b.balance)}*`,
    ];
    if (app?.upiId) lines.push('', `${tr('bill.upi')}: ${app.upiId}`);
    lines.push('', tr('bill.thanks'));
    return lines.join('\n');
  }

  /**
   * WhatsApp: pending > 0 + UPI id → QR dialog (share picture + bill); otherwise WhatsApp with the bill text.
   * The WhatsApp tab is opened at once (still inside the tap) so the browser does not block it as a pop-up.
   */
  async sendWhatsApp(f: Doc<Farmer>, bal?: FarmerBalance, done?: Doc<Spray>[], dueHint?: number): Promise<void> {
    // Decide BEFORE any await (pop-up blockers): pending already known from the page/list.
    const due = bal?.balance ?? dueHint ?? 0;
    const withQr = !!this.rates.app()?.upiId && due > 0;
    const tab = withQr ? null : window.open('', '_blank');
    try {
      const b = bal ?? (await this.balances.farmer(f.id));
      const text = await this.text(f, b, done);
      if (this.rates.app()?.upiId && b.balance > 0) {
        tab?.close();
        await this.showQr(f, b.balance, text);
        return;
      }
      const url = `https://wa.me/${f.mobile ? '91' + f.mobile : ''}?text=${encodeURIComponent(text)}`;
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.open(url, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      this.ui.error(e);
    }
  }

  /** UPI QR for the pending amount (scan on the spot, or share on WhatsApp). */
  async showQr(f: Doc<Farmer>, amount: number, text?: string): Promise<void> {
    await this.rates.load();
    const app = this.rates.app();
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
      amount: Math.max(0, amount),
      text: text ?? (await this.text(f)),
    });
  }

  async copy(f: Doc<Farmer>, bal?: FarmerBalance, done?: Doc<Spray>[]): Promise<void> {
    const text = await this.text(f, bal, done);
    try {
      await navigator.clipboard.writeText(text);
      this.ui.toast('bill.copied');
    } catch {
      window.prompt('', text);
    }
  }
}
