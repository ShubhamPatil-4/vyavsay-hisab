import { Injectable, inject, signal } from '@angular/core';
import { Cursor, DbService, Page, limit, orderBy, where } from './db.service';
import { Doc, Driver, Farmer, Plot } from './models';

export type FarmerInput = Pick<Farmer, 'name' | 'village' | 'mobile'>;
export type DriverInput = Pick<Driver, 'name' | 'mobile'>;
export type PlotInput = Pick<Plot, 'farmerId' | 'name' | 'plants' | 'rowFt' | 'plantFt' | 'gunthaDirect'>;

/** Farmers, drivers and plots (owner-managed records). */
@Injectable({ providedIn: 'root' })
export class PeopleService {
  private db = inject(DbService);

  /** Drivers are few (≤10) — cached list. */
  readonly drivers = signal<Doc<Driver>[]>([]);
  private driversLoaded: Promise<Doc<Driver>[]> | null = null;

  // ---------- Farmers ----------
  farmersPage(after: Cursor | null = null): Promise<Page<Farmer>> {
    return this.db.page<Farmer>('farmers', [orderBy('nameLower')], after);
  }

  /** Prefix search on name and village (Firestore has no substring search). */
  async searchFarmers(text: string, max = 20): Promise<Doc<Farmer>[]> {
    const q = text.trim().toLowerCase();
    if (!q) return (await this.farmersPage()).rows;
    const end = q + '';
    const [byName, byVillage] = await Promise.all([
      this.db.list<Farmer>(this.db.q('farmers', where('nameLower', '>=', q), where('nameLower', '<=', end), orderBy('nameLower'), limit(max))),
      this.db.list<Farmer>(
        this.db.q('farmers', where('villageLower', '>=', q), where('villageLower', '<=', end), orderBy('villageLower'), limit(max)),
      ),
    ]);
    const seen = new Map<string, Doc<Farmer>>();
    [...byName, ...byVillage].forEach((f) => seen.set(f.id, f));
    return [...seen.values()].sort((a, b) => a.nameLower.localeCompare(b.nameLower));
  }

  farmer(id: string) {
    return this.db.get<Farmer>('farmers', id);
  }

  async saveFarmer(v: FarmerInput, id?: string): Promise<string> {
    const data = {
      name: v.name.trim(),
      nameLower: v.name.trim().toLowerCase(),
      village: v.village.trim(),
      villageLower: v.village.trim().toLowerCase(),
      mobile: v.mobile.trim(),
    };
    if (id) {
      await this.db.update('farmers', id, data);
      return id;
    }
    const w = this.db.create('farmers', data);
    await w;
    return w.id;
  }

  /** True if the farmer/driver has sprays or payments (then they cannot be deleted). */
  async hasRecords(kind: 'farmer' | 'driver', id: string): Promise<boolean> {
    const [s, p] = await Promise.all([
      this.db.list(this.db.q('sprays', where(kind === 'farmer' ? 'farmerId' : 'driverId', '==', id), limit(1))),
      this.db.list(this.db.q('payments', where('personId', '==', id), limit(1))),
    ]);
    return s.length > 0 || p.length > 0;
  }

  async deleteFarmer(id: string): Promise<void> {
    const plots = await this.plots(id);
    await this.db.commit((b) => {
      plots.forEach((p) => b.delete('plots', p.id));
      b.delete('farmers', id);
    });
  }

  // ---------- Drivers ----------
  loadDrivers(force = false): Promise<Doc<Driver>[]> {
    if (!this.driversLoaded || force) {
      this.driversLoaded = this.db.list<Driver>(this.db.q('drivers', orderBy('name'))).then((d) => {
        this.drivers.set(d);
        return d;
      });
    }
    return this.driversLoaded;
  }

  driver(id: string) {
    return this.db.get<Driver>('drivers', id);
  }

  async saveDriver(v: DriverInput, id?: string): Promise<string> {
    const data = { name: v.name.trim(), mobile: v.mobile.trim() };
    let out = id;
    if (id) await this.db.update('drivers', id, data);
    else {
      const w = this.db.create('drivers', { ...data, active: true });
      await w;
      out = w.id;
    }
    await this.loadDrivers(true);
    return out!;
  }

  async deleteDriver(id: string): Promise<void> {
    await this.db.remove('drivers', id);
    await this.loadDrivers(true);
  }

  // ---------- Plots ----------
  plots(farmerId: string): Promise<Doc<Plot>[]> {
    return this.db.list<Plot>(this.db.q('plots', where('farmerId', '==', farmerId), orderBy('name')));
  }

  plot(id: string) {
    return this.db.get<Plot>('plots', id);
  }

  async savePlot(v: PlotInput, id?: string): Promise<string> {
    const data = {
      farmerId: v.farmerId,
      name: v.name.trim(),
      plants: Number(v.plants) || 0,
      rowFt: Number(v.rowFt) || 0,
      plantFt: Number(v.plantFt) || 0,
      gunthaDirect: v.gunthaDirect && Number(v.gunthaDirect) > 0 ? Number(v.gunthaDirect) : null,
    };
    if (id) {
      await this.db.update('plots', id, data);
      return id;
    }
    const w = this.db.create('plots', { ...data, lastSprayDate: null, nextDue: null });
    await w;
    return w.id;
  }

  deletePlot(id: string) {
    return this.db.remove('plots', id);
  }

  /** Plots whose next spray is due on/before the date (small, filtered query). */
  duePlots(onOrBefore: string, max = 50): Promise<Doc<Plot>[]> {
    return this.db.list<Plot>(this.db.q('plots', where('nextDue', '<=', onOrBefore), orderBy('nextDue'), limit(max)));
  }
}
