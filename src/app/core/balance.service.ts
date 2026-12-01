import { Injectable, inject } from '@angular/core';
import { DbService, where } from './db.service';

export interface FarmerBalance {
  total: number;
  received: number;
  balance: number;
  sprays: number;
}

export interface DriverBalance {
  sprays: number;
  guntha: number;
  earned: number;
  paid: number;
  balance: number;
}

export interface Totals {
  sprays: number;
  guntha: number;
  amount: number;
  driverAmount: number;
  profit: number;
  received: number;
  paidDrivers: number;
}

/**
 * Balances via Firestore aggregation queries (sum/count) — never reads every spray.
 * Farmer balance = Σ amount of Done sprays − Σ farmer-in payments (all seasons → carries forward).
 * Driver balance = Σ driverAmount of Done sprays − Σ driver-out payments.
 */
@Injectable({ providedIn: 'root' })
export class BalanceService {
  private db = inject(DbService);

  private range(from?: string, to?: string) {
    return [...(from ? [where('date', '>=', from)] : []), ...(to ? [where('date', '<=', to)] : [])];
  }

  async farmer(farmerId: string): Promise<FarmerBalance> {
    const [s, p] = await Promise.all([
      this.db.sums(this.db.q('sprays', where('farmerId', '==', farmerId), where('status', '==', 'done')), ['amount'] as const),
      this.db.sums(this.db.q('payments', where('type', '==', 'farmer-in'), where('personId', '==', farmerId)), ['amount'] as const),
    ]);
    return { total: s.amount, received: p.amount, balance: s.amount - p.amount, sprays: s.count };
  }

  async driver(driverId: string, from?: string, to?: string): Promise<DriverBalance> {
    const [s, p] = await Promise.all([
      this.db.sums(
        this.db.q('sprays', where('driverId', '==', driverId), where('status', '==', 'done'), ...this.range(from, to)),
        ['driverAmount', 'guntha'] as const,
      ),
      this.db.sums(
        this.db.q('payments', where('type', '==', 'driver-out'), where('personId', '==', driverId), ...this.range(from, to)),
        ['amount'] as const,
      ),
    ]);
    return {
      sprays: s.count,
      guntha: Math.round(s.guntha * 100) / 100,
      earned: s.driverAmount,
      paid: p.amount,
      balance: s.driverAmount - p.amount,
    };
  }

  async totals(from?: string, to?: string): Promise<Totals> {
    const [s, inc, out] = await Promise.all([
      this.db.sums(this.db.q('sprays', where('status', '==', 'done'), ...this.range(from, to)), ['amount', 'driverAmount', 'guntha'] as const),
      this.db.sums(this.db.q('payments', where('type', '==', 'farmer-in'), ...this.range(from, to)), ['amount'] as const),
      this.db.sums(this.db.q('payments', where('type', '==', 'driver-out'), ...this.range(from, to)), ['amount'] as const),
    ]);
    return {
      sprays: s.count,
      guntha: Math.round(s.guntha * 100) / 100,
      amount: s.amount,
      driverAmount: s.driverAmount,
      profit: s.amount - s.driverAmount,
      received: inc.amount,
      paidDrivers: out.amount,
    };
  }

  /** Done-spray sums only (1 aggregation) — used for the monthly chart. */
  async sprayTotals(from: string, to: string): Promise<{ sprays: number; amount: number; driverAmount: number; profit: number }> {
    const s = await this.db.sums(
      this.db.q('sprays', where('status', '==', 'done'), ...this.range(from, to)),
      ['amount', 'driverAmount'] as const,
    );
    return { sprays: s.count, amount: s.amount, driverAmount: s.driverAmount, profit: s.amount - s.driverAmount };
  }

  /** All-time pending: from farmers and to drivers. */
  async pending(): Promise<{ fromFarmers: number; toDrivers: number }> {
    const t = await this.totals();
    return { fromFarmers: t.amount - t.received, toDrivers: t.driverAmount - t.paidDrivers };
  }
}
