import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { DbService, limit, orderBy, where } from './db.service';
import { todayStr } from './date.util';
import { AppSettings, DEFAULT_RATES, Doc, Rates, Season } from './models';

/** settings/rates, settings/app and the open season. Loaded once per login (3 small reads). */
@Injectable({ providedIn: 'root' })
export class RatesService {
  private db = inject(DbService);
  private auth = inject(AuthService);

  readonly rates = signal<Rates>(DEFAULT_RATES);
  readonly app = signal<AppSettings | null>(null);
  readonly openSeason = signal<Doc<Season> | null>(null);
  readonly loaded = signal(false);
  readonly seasonOpen = computed(() => !!this.openSeason());
  private loading: Promise<void> | null = null;

  constructor() {
    effect(() => {
      const p = this.auth.profile();
      if (p?.active) void this.load();
      else {
        this.loading = null;
        this.loaded.set(false);
      }
    });
  }

  load(force = false): Promise<void> {
    if (!this.loading || force) this.loading = this.doLoad();
    return this.loading;
  }

  private async doLoad(): Promise<void> {
    const role = this.auth.profile()?.role;
    try {
      const [rates, app] = await Promise.all([
        role === 'owner' ? this.db.get<Rates>('settings', 'rates') : Promise.resolve(null),
        this.db.get<AppSettings>('settings', 'app'),
      ]);
      this.app.set(app);
      if (role === 'owner') {
        if (!rates) {
          // Only the admin may write settings — for anyone else just use the defaults (never block loading).
          await this.db.merge('settings', 'rates', { ...DEFAULT_RATES }).catch(() => undefined);
          this.rates.set(DEFAULT_RATES);
        } else {
          this.rates.set({ ...DEFAULT_RATES, ...stripMeta(rates) });
        }
        await this.loadSeason(true);
      }
    } catch (e) {
      console.error('settings load failed', e);
    } finally {
      this.loaded.set(true);
    }
  }

  async loadSeason(seedIfNone = false): Promise<Doc<Season> | null> {
    const open = await this.db.list<Season>(this.db.q('seasons', where('status', '==', 'open'), limit(1)));
    let s = open[0] ?? null;
    if (!s && seedIfNone) {
      const any = await this.db.list<Season>(this.db.q('seasons', orderBy('start', 'desc'), limit(1)));
      if (!any.length) s = await this.startSeason(defaultSeasonName(), todayStr());
    }
    this.openSeason.set(s);
    return s;
  }

  async saveRates(r: Rates): Promise<void> {
    await this.db.merge('settings', 'rates', r);
    this.rates.set(r);
  }

  async saveApp(a: Partial<AppSettings>): Promise<void> {
    await this.db.merge('settings', 'app', a);
    this.app.update((cur) => ({ ...(cur as AppSettings), ...a }));
  }

  async startSeason(name: string, start: string): Promise<Doc<Season>> {
    const data: Season = { name, start, end: null, status: 'open' };
    const w = this.db.create('seasons', data);
    await w;
    const s = { id: w.id, ...data };
    this.openSeason.set(s);
    return s;
  }

  async closeSeason(id: string, end: string): Promise<void> {
    await this.db.update('seasons', id, { status: 'closed', end });
    if (this.openSeason()?.id === id) this.openSeason.set(null);
  }
}

function stripMeta(r: Rates): Rates {
  const { rate, driverRate, sqftPerGuntha, waterMult, waterFactor, pumpExtra, repeatDays } = r;
  return { rate, driverRate, sqftPerGuntha, waterMult, waterFactor, pumpExtra, repeatDays };
}

/** e.g. "2026-27" — Indian agricultural year style. */
export function defaultSeasonName(d = new Date()): string {
  const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
