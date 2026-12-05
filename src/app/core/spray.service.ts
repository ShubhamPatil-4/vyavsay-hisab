import { Injectable, inject } from '@angular/core';
import { CalcService } from './calc.service';
import { Cond, Cursor, DbService, Page, WriteResult, limit, orderBy, where } from './db.service';
import { addDays } from './date.util';
import { Doc, PayMode, Payment, PaymentType, Plot, Spray, SprayStatus } from './models';

export interface SprayFilter {
  from?: string;
  to?: string;
  farmerId?: string;
  driverId?: string;
  status?: SprayStatus | '';
}

export interface PaymentFilter {
  from?: string;
  to?: string;
  type?: PaymentType | '';
  personId?: string;
}

export type SprayInput = Omit<Spray, 'doneAt' | 'doneBy'>;

export interface PaymentInput {
  type: PaymentType;
  personId: string;
  personName: string;
  date: string;
  seasonId: string;
  amount: number;
  mode: PayMode;
  note: string;
}

/** Sprays and payments. Every spray stores the rates used, so later rate changes never alter it. */
@Injectable({ providedIn: 'root' })
export class SprayService {
  private db = inject(DbService);
  private calc = inject(CalcService);

  // ---------- Sprays ----------
  spray(id: string) {
    return this.db.get<Spray>('sprays', id);
  }

  spraysPage(f: SprayFilter, after: Cursor | null = null, size?: number): Promise<Page<Spray>> {
    const cs: Cond[] = [];
    if (f.farmerId) cs.push(where('farmerId', '==', f.farmerId));
    else if (f.driverId) cs.push(where('driverId', '==', f.driverId));
    if (f.status) cs.push(where('status', '==', f.status));
    if (f.from) cs.push(where('date', '>=', f.from));
    if (f.to) cs.push(where('date', '<=', f.to));
    cs.push(orderBy('date', 'desc'));
    return this.db.page<Spray>('sprays', cs, after, size).then((p) => ({
      ...p,
      // farmer + driver together: driver is filtered client-side (keeps the index count small)
      rows: f.farmerId && f.driverId ? p.rows.filter((r) => r.driverId === f.driverId) : p.rows,
    }));
  }

  /** Planned sprays dated on/before the given day (due today or overdue). */
  plannedDue(onOrBefore: string, max = 50): Promise<Doc<Spray>[]> {
    return this.db.list<Spray>(
      this.db.q('sprays', where('status', '==', 'planned'), where('date', '<=', onOrBefore), orderBy('date'), limit(max)),
    );
  }

  plannedForFarmer(farmerId: string, max = 20): Promise<Doc<Spray>[]> {
    return this.db.list<Spray>(
      this.db.q('sprays', where('farmerId', '==', farmerId), where('status', '==', 'planned'), orderBy('date'), limit(max)),
    );
  }

  /**
   * Creates (or updates) a spray; optionally also a Planned follow-up spray N days later.
   * Updates the plot's lastSprayDate / nextDue when the spray is Done.
   */
  /** A Done spray already saved for this plot on this day (to catch double entries). */
  async doneOn(plotId: string, date: string): Promise<Doc<Spray> | null> {
    const r = await this.db.list<Spray>(
      this.db.q('sprays', where('plotId', '==', plotId), where('status', '==', 'done'), where('date', '==', date), limit(1)),
    );
    return r[0] ?? null;
  }

  /**
   * The Planned spray that a new Done spray on `date` fulfils: same plot, planned on/before date + 3 days
   * (done a little early or late). Earliest first. null = none.
   */
  plannedToReplace(planned: Doc<Spray>[], plotId: string, date: string): Doc<Spray> | null {
    const until = addDays(date, 3);
    return planned.filter((p) => p.plotId === plotId && p.status === 'planned' && p.date <= until).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  }

  /**
   * `replacePlannedId`: a Planned spray of the same plot that this new Done spray fulfils — deleted in the
   * same batch so it does not stay in the due list forever.
   */
  async saveSpray(v: SprayInput, id?: string, next?: { days: number }, replacePlannedId?: string): Promise<WriteResult> {
    const sprayId = id ?? this.db.newId('sprays');
    const prev = id ? await this.spray(id) : null;
    const done = v.status === 'done';
    const doneFields =
      done && prev?.status !== 'done'
        ? { doneAt: this.db.now(), doneBy: this.db.uid }
        : done
          ? {}
          : { doneAt: null, doneBy: null };
    const nextId = next ? this.db.newId('sprays') : '';
    const r = await this.db.commit((b) => {
      if (id) b.update('sprays', sprayId, this.db.stampUpdate({ ...v, ...doneFields }));
      else b.set('sprays', sprayId, this.db.stampCreate({ ...v, doneAt: null, doneBy: null, ...doneFields }));
      if (replacePlannedId && replacePlannedId !== sprayId) b.delete('sprays', replacePlannedId);
      if (next) {
        const nextDate = addDays(v.date, next.days);
        b.set('sprays', nextId, this.db.stampCreate({ ...v, date: nextDate, status: 'planned', note: '', doneAt: null, doneBy: null }));
      }
    });
    await this.recomputePlot(v.plotId);
    if (prev && prev.plotId !== v.plotId) await this.recomputePlot(prev.plotId);
    return r;
  }

  async markDone(s: Doc<Spray>): Promise<WriteResult> {
    const r = await this.db.update('sprays', s.id, { status: 'done', doneAt: this.db.now(), doneBy: this.db.uid });
    await this.recomputePlot(s.plotId);
    return r;
  }

  async deleteSpray(s: Doc<Spray>): Promise<WriteResult> {
    const r = await this.db.remove('sprays', s.id);
    await this.recomputePlot(s.plotId);
    return r;
  }

  /** plot.lastSprayDate = latest Done spray; plot.nextDue = that date + its repeatDays. */
  async recomputePlot(plotId: string): Promise<void> {
    if (!plotId) return;
    try {
      const last = await this.db.list<Spray>(
        this.db.q('sprays', where('plotId', '==', plotId), where('status', '==', 'done'), orderBy('date', 'desc'), limit(1)),
      );
      const s = last[0];
      const patch: Partial<Plot> = s
        ? { lastSprayDate: s.date, nextDue: this.calc.nextDue(s.date, s.repeatDays || 7) }
        : { lastSprayDate: null, nextDue: null };
      await this.db.update('plots', plotId, patch);
    } catch (e) {
      // plot deleted or offline — not critical
      console.warn('recomputePlot', e);
    }
  }

  // ---------- Payments ----------
  paymentsPage(f: PaymentFilter, after: Cursor | null = null, size?: number): Promise<Page<Payment>> {
    const cs: Cond[] = [];
    if (f.type) cs.push(where('type', '==', f.type));
    if (f.personId) cs.push(where('personId', '==', f.personId));
    if (f.from) cs.push(where('date', '>=', f.from));
    if (f.to) cs.push(where('date', '<=', f.to));
    cs.push(orderBy('date', 'desc'));
    return this.db.page<Payment>('payments', cs, after, size);
  }

  payment(id: string) {
    return this.db.get<Payment>('payments', id);
  }

  async savePayment(v: PaymentInput, id?: string): Promise<WriteResult> {
    const data = { ...v, amount: Math.round(Number(v.amount) || 0) };
    return id ? this.db.update('payments', id, data) : this.db.create('payments', data);
  }

  deletePayment(id: string) {
    return this.db.remove('payments', id);
  }
}
