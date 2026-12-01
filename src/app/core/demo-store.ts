import { Injectable } from '@angular/core';
import { Timestamp } from '@angular/fire/firestore';
import { CalcService } from './calc.service';
import { addDays, todayStr } from './date.util';
import { DEFAULT_RATES, Doc } from './models';
import type { ColName, Cond, QuerySpec } from './db.service';

type Row = Record<string, unknown>;
type Data = Partial<Record<ColName, Record<string, Row>>>;

const KEY = 'sprayHisab.demo.v2';

/**
 * DEMO MODE ONLY (npm run demo): an in-memory "Firestore" persisted in localStorage,
 * pre-filled with Marathi sample data. Never used in the real (emulator / production) build.
 */
@Injectable({ providedIn: 'root' })
export class DemoStore {
  static readonly OWNER_UID = 'demo-owner';
  static readonly USERNAME = 'admin';
  static readonly PASSWORD = 'admin123';

  private data: Data = this.load() ?? seed();
  private seq = 0;

  newId(): string {
    return 'd' + Date.now().toString(36) + (this.seq++).toString(36) + Math.random().toString(36).slice(2, 6);
  }

  reset(): void {
    this.data = seed();
    this.save();
  }

  get<T>(col: ColName, id: string): Doc<T> | null {
    const r = this.data[col]?.[id];
    return r ? ({ id, ...structuredCloneSafe(r) } as Doc<T>) : null;
  }

  set(col: ColName, id: string, d: object, merge = false): void {
    const c = (this.data[col] ??= {});
    c[id] = merge ? { ...(c[id] ?? {}), ...(d as Row) } : { ...(d as Row) };
    this.save();
  }

  update(col: ColName, id: string, d: object): void {
    const c = this.data[col] ?? {};
    if (!c[id]) throw Object.assign(new Error('not-found'), { code: 'not-found' });
    c[id] = { ...c[id], ...(d as Row) };
    this.save();
  }

  delete(col: ColName, id: string): void {
    delete this.data[col]?.[id];
    this.save();
  }

  query<T>(spec: QuerySpec): Doc<T>[] {
    let rows = Object.entries(this.data[spec.col] ?? {}).map(([id, r]) => ({ id, ...r }) as Row);
    const wheres = spec.cs.filter((c): c is Extract<Cond, { k: 'where' }> => c.k === 'where');
    const orders = spec.cs.filter((c): c is Extract<Cond, { k: 'order' }> => c.k === 'order');
    const lim = spec.cs.find((c): c is Extract<Cond, { k: 'limit' }> => c.k === 'limit');
    rows = rows.filter((r) => wheres.every((w) => match(r[w.f], w.op, w.v)));
    if (orders.length) {
      rows.sort((a, b) => {
        for (const o of orders) {
          const x = cmp(a[o.f], b[o.f]);
          if (x) return o.dir === 'desc' ? -x : x;
        }
        return 0;
      });
    }
    if (lim) rows = rows.slice(0, lim.n);
    return rows.map((r) => structuredCloneSafe(r) as Doc<T>);
  }

  private load(): Data | null {
    try {
      const s = localStorage.getItem(KEY);
      return s ? (JSON.parse(s, revive) as Data) : null;
    } catch {
      return null;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data, replace));
    } catch {
      /* storage full / private mode — keep in memory */
    }
  }
}

// ---------- helpers ----------
function match(a: unknown, op: string, b: unknown): boolean {
  if (op === '==') return a === b;
  if (a == null || typeof a !== typeof b) return false; // Firestore: range filters skip missing / other types
  const c = cmp(a, b);
  return op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : c >= 0;
}

function cmp(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (a instanceof Timestamp && b instanceof Timestamp) return a.toMillis() - b.toMillis();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function replace(this: unknown, _k: string, v: unknown): unknown {
  return v && typeof v === 'object' && 'seconds' in v && 'nanoseconds' in v ? { __ts: (v as Timestamp).toMillis?.() ?? 0 } : v;
}

function revive(_k: string, v: unknown): unknown {
  return v && typeof v === 'object' && '__ts' in (v as Row) ? Timestamp.fromMillis(Number((v as Row)['__ts'])) : v;
}

function structuredCloneSafe(r: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) out[k] = v;
  return out;
}

// ---------- sample data ----------
function seed(): Data {
  const calc = new CalcService();
  const today = todayStr();
  const uid = DemoStore.OWNER_UID;
  let t = Date.now() - 200 * 86400000;
  const meta = () => {
    t += 60000;
    const ts = Timestamp.fromMillis(t);
    return { business: 'spray', createdAt: ts, updatedAt: ts, createdBy: uid, updatedBy: uid };
  };
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);

  const d: Data = { users: {}, settings: {}, seasons: {}, farmers: {}, drivers: {}, plots: {}, sprays: {}, payments: {} };
  d.users![uid] = { ...meta(), name: 'मालक (डेमो)', username: DemoStore.USERNAME, role: 'owner', lang: 'mr', active: true };
  d.settings!['setup'] = { ...meta(), done: true, ownerUid: uid };
  d.settings!['app'] = { ...meta(), ownerUid: uid, businessName: 'पाटील फवारणी सेवा', ownerMobile: '9876543210', upiId: 'patilspray@upi' };
  d.settings!['rates'] = { ...meta(), ...DEFAULT_RATES };

  const seasonStart = addDays(today, -175);
  d.seasons!['s-old'] = { ...meta(), name: '2025-26', start: addDays(seasonStart, -300), end: addDays(seasonStart, -1), status: 'closed' };
  d.seasons!['s-cur'] = { ...meta(), name: '2026-27', start: seasonStart, end: null, status: 'open' };

  const drivers = [
    { id: 'dr1', name: 'बाळू गायकवाड', mobile: '9822001122' },
    { id: 'dr2', name: 'सचिन मोरे', mobile: '9822003344' },
  ];
  drivers.forEach((x) => (d.drivers![x.id] = { ...meta(), name: x.name, mobile: x.mobile, active: true }));

  const farmers: [string, string, string][] = [
    ['रामचंद्र पाटील', 'शिरोळ', '9890011111'],
    ['सुनील जाधव', 'जयसिंगपूर', '9890022222'],
    ['गणेश माने', 'कुरुंदवाड', '9890033333'],
    ['विठ्ठल शिंदे', 'शिरोळ', '9890044444'],
    ['अनिल पवार', 'नांदणी', '9890055555'],
    ['संजय कदम', 'उदगाव', '9890066666'],
    ['महादेव चव्हाण', 'कुरुंदवाड', '9890077777'],
    ['प्रकाश देसाई', 'जयसिंगपूर', ''],
  ];
  const plotDefs: [string, number, number, number, number | null][] = [
    ['डाळिंब प्लॉट १', 430, 4, 7, null],
    ['द्राक्ष बाग', 0, 0, 0, 20],
    ['डाळिंब नवीन', 600, 5, 8, null],
    ['मळा', 0, 0, 0, 40],
    ['डाळिंब जुना', 350, 4, 6, null],
  ];
  const medicines = ['बुरशीनाशक', 'कीटकनाशक', 'बोर्डो मिश्रण', 'सल्फर', 'कॉपर ऑक्सीक्लोराईड'];

  farmers.forEach(([name, village, mobile], fi) => {
    const fid = 'f' + (fi + 1);
    d.farmers![fid] = { ...meta(), name, nameLower: name.toLowerCase(), village, villageLower: village.toLowerCase(), mobile };
    const nPlots = fi % 3 === 0 ? 2 : 1;
    let farmerTotal = 0;
    for (let pi = 0; pi < nPlots; pi++) {
      const [pname, plants, rowFt, plantFt, gd] = plotDefs[(fi + pi) % plotDefs.length];
      const pid = `${fid}-p${pi + 1}`;
      const c = calc.calc({ plants, rowFt, plantFt, gunthaDirect: gd });
      // spray history: weekly, ending 3–9 days ago (so some plots are due / overdue today)
      const lastGap = [3, 7, 9, 5, 8, 6, 10, 4][(fi + pi) % 8];
      const count = 14 + ((fi + pi) % 8); // ~3–5 months of weekly sprays
      let lastDate: string | null = null;
      for (let k = count - 1; k >= 0; k--) {
        const date = addDays(today, -(lastGap + k * 7));
        if (date < seasonStart) continue;
        const drv = drivers[(fi + k) % 2];
        const m = calc.money(c.guntha, DEFAULT_RATES.rate, DEFAULT_RATES.driverRate);
        const sid = `${pid}-s${k}`;
        d.sprays![sid] = {
          ...meta(),
          farmerId: fid, farmerName: name, village, plotId: pid, plotName: pname,
          driverId: drv.id, driverName: drv.name, date, seasonId: 's-cur',
          plants, guntha: c.guntha, rate: DEFAULT_RATES.rate, amount: m.amount,
          driverRate: DEFAULT_RATES.driverRate, driverAmount: m.driverAmount, water: c.water, repeatDays: 7,
          medicine: medicines[(fi + k) % medicines.length], note: '', status: 'done',
          doneAt: Timestamp.fromMillis(Date.parse(date)), doneBy: uid,
        };
        farmerTotal += m.amount;
        if (!lastDate || date > lastDate) lastDate = date;
      }
      // a planned next spray for some plots (today or soon)
      if ((fi + pi) % 3 === 1 && lastDate) {
        const date = addDays(lastDate, 7);
        const drv = drivers[fi % 2];
        const m = calc.money(c.guntha, DEFAULT_RATES.rate, DEFAULT_RATES.driverRate);
        d.sprays![`${pid}-next`] = {
          ...meta(),
          farmerId: fid, farmerName: name, village, plotId: pid, plotName: pname,
          driverId: drv.id, driverName: drv.name, date, seasonId: 's-cur',
          plants, guntha: c.guntha, rate: DEFAULT_RATES.rate, amount: m.amount,
          driverRate: DEFAULT_RATES.driverRate, driverAmount: m.driverAmount, water: c.water, repeatDays: 7,
          medicine: medicines[fi % medicines.length], note: '', status: 'planned', doneAt: null, doneBy: null,
        };
      }
      d.plots![pid] = {
        ...meta(), farmerId: fid, name: pname, plants, rowFt, plantFt, gunthaDirect: gd,
        lastSprayDate: lastDate, nextDue: lastDate ? addDays(lastDate, 7) : null,
      };
    }
    // payments: some farmers fully paid, some partly, one advance
    const share = [1, 0.6, 0.3, 1, 0.5, 0, 0.8, 1.05][fi];
    let left = Math.round((farmerTotal * share) / 100) * 100;
    let k = 0;
    while (left > 0 && k < 8) {
      const amt = k === 7 ? left : Math.min(left, Math.round((1200 + rand() * 2500) / 100) * 100);
      const pid = `pay-${fid}-${k}`;
      d.payments![pid] = {
        ...meta(), type: 'farmer-in', personId: fid, personName: name, date: addDays(today, -(150 - k * 19 + fi)),
        seasonId: 's-cur', amount: amt, mode: (['cash', 'upi', 'bank'] as const)[(fi + k) % 3], note: '',
      };
      left -= amt;
      k++;
    }
  });

  // driver payments
  [['dr1', 2500, 120], ['dr2', 2200, 100], ['dr1', 3000, 70], ['dr2', 2600, 45], ['dr1', 1500, 30], ['dr1', 1000, 10], ['dr2', 1200, 20]].forEach(([id, amt, ago], i) => {
    const drv = drivers.find((x) => x.id === id)!;
    d.payments![`dpay-${i}`] = {
      ...meta(), type: 'driver-out', personId: drv.id, personName: drv.name, date: addDays(today, -Number(ago)),
      seasonId: 's-cur', amount: amt, mode: 'cash', note: '',
    };
  });
  return d;
}
