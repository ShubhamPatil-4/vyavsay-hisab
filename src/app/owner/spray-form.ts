import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Location, NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalcService, round2 } from '../core/calc.service';
import { addDays, todayStr } from '../core/date.util';
import { Doc, Farmer, Plot, Spray, SprayStatus } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayInput, SprayService } from '../core/spray.service';
import { FarmerPicker } from '../shared/farmer-picker';
import { DateField } from '../shared/date-field';
import { PageShell } from '../shared/page-shell';
import { GunthaPipe, InitialsPipe, InrPipe, ShortDatePipe, formatInr } from '../shared/pipes';
import { ScreenService } from '../shared/screen.service';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

/** Add / edit spray. Amounts auto-fill from the plot and current rates; saved sprays keep their locked rates. */
@Component({
  selector: 'app-spray-form',
  imports: [AppButton,
    NgTemplateOutlet,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatIconModule,
    MatChipsModule,
    MatAutocompleteModule,
    MatProgressBarModule,
    TranslocoPipe,
    FarmerPicker,
    DateField,
    PageShell,
    GunthaPipe,
    InrPipe,
    InitialsPipe,
    ShortDatePipe,
  ],
  templateUrl: './spray-form.html',
  styleUrl: './spray-form.scss',
})
export class SprayForm implements OnInit {
  /** Route param (edit) and query params (new). */
  readonly id = input<string>();
  readonly farmerId = input<string>();
  readonly plotId = input<string>();
  readonly date = input<string>();

  readonly screen = inject(ScreenService);
  readonly people = inject(PeopleService);
  readonly ratesSvc = inject(RatesService);
  private sprays = inject(SprayService);
  private calc = inject(CalcService);
  private ui = inject(UiService);
  private router = inject(Router);
  private location = inject(Location);

  readonly existing = signal<Doc<Spray> | null>(null);
  readonly farmer = signal<Doc<Farmer> | null>(null);
  readonly plots = signal<Doc<Plot>[]>([]);
  /** The farmer's Planned sprays (to replace the one a new Done spray fulfils). */
  private readonly planned = signal<Doc<Spray>[]>([]);
  readonly plotSel = signal<string>('');
  readonly driverSel = signal<string>('');
  readonly sprayDate = signal(todayStr());
  readonly medicine = signal('');
  readonly note = signal('');
  readonly status = signal<SprayStatus>('done');
  readonly gunthaOverride = signal<number | null>(null);
  readonly repeatDays = signal(7);
  readonly alsoNext = signal(false);
  readonly busy = signal(false);
  readonly loading = signal(true);
  readonly submitted = signal(false);
  /** Phone: medicine, guntha override, note, status, next spray stay folded under "More details". */
  readonly showMore = signal(false);
  /** Farmer came from the farmer page (or an existing spray) → no picker on the phone screen. */
  readonly fixedFarmer = computed(() => !!this.existing() || !!this.farmerId());

  readonly plot = computed(() => this.plots().find((p) => p.id === this.plotSel()) ?? null);
  /** Locked rates for an existing spray; current rates for a new one. */
  readonly rateUsed = computed(() => this.existing()?.rate ?? this.ratesSvc.rates().rate);
  readonly driverRateUsed = computed(() => this.existing()?.driverRate ?? this.ratesSvc.rates().driverRate);
  readonly base = computed(() => this.calc.calc(this.plot() ?? {}, { ...this.ratesSvc.rates(), rate: this.rateUsed(), driverRate: this.driverRateUsed() }));
  readonly guntha = computed(() => {
    const o = this.gunthaOverride();
    return o != null && o > 0 ? round2(o) : this.base().guntha;
  });
  readonly money = computed(() => this.calc.money(this.guntha(), this.rateUsed(), this.driverRateUsed()));
  readonly water = computed(() => {
    const e = this.existing();
    return e && e.plotId === this.plotSel() ? e.water : this.base().water;
  });
  readonly result = computed(() => ({ ...this.base(), guntha: this.guntha(), acre: round2(this.guntha() / 40), ...this.money(), water: this.water() }));
  readonly readOnly = computed(() => {
    const e = this.existing();
    return !!e && e.seasonId !== this.ratesSvc.openSeason()?.id;
  });
  readonly nextDate = computed(() => addDays(this.sprayDate(), this.repeatDays()));
  readonly today = todayStr();
  /** New Done spray → the Planned spray of this plot it fulfils (deleted on save). */
  readonly replaces = computed(() =>
    this.existing() || this.status() !== 'done' || !this.plotSel() ? null : this.sprays.plannedToReplace(this.planned(), this.plotSel(), this.sprayDate()),
  );
  readonly canSave = computed(() => !!this.farmer() && !!this.plot() && !!this.sprayDate() && this.guntha() > 0 && !this.readOnly());

  /** Medicine names used before on this device — shown as quick suggestions. */
  readonly recentMedicines = signal<string[]>(loadMedicines());
  readonly medicineOptions = computed(() => {
    const q = this.medicine().trim().toLowerCase();
    return this.recentMedicines().filter((m) => !q || m.toLowerCase().includes(q)).slice(0, 8);
  });

  plotGuntha(p: Plot): number {
    return this.calc.calc(p, this.ratesSvc.rates()).guntha;
  }

  selectPlot(id: string): void {
    if (this.readOnly()) return;
    this.plotSel.set(id);
    this.gunthaOverride.set(null);
  }

  async ngOnInit(): Promise<void> {
    try {
      await Promise.all([this.people.loadDrivers(), this.ratesSvc.load()]);
      this.repeatDays.set(this.ratesSvc.rates().repeatDays === 6 ? 6 : 7);
      const id = this.id();
      if (id) {
        const s = await this.sprays.spray(id);
        if (!s) {
          this.ui.toast('common.notFound');
          this.location.back();
          return;
        }
        this.existing.set(s);
        this.sprayDate.set(s.date);
        this.medicine.set(s.medicine);
        this.note.set(s.note);
        this.status.set(s.status);
        this.driverSel.set(s.driverId ?? '');
        this.repeatDays.set(s.repeatDays === 6 ? 6 : 7);
        const f = await this.people.farmer(s.farmerId);
        this.farmer.set(f);
        await this.loadPlots(s.farmerId);
        this.plotSel.set(s.plotId);
        const g = this.calc.calc(this.plot() ?? {}, this.ratesSvc.rates()).guntha;
        if (s.guntha !== g) this.gunthaOverride.set(s.guntha);
      } else {
        if (this.date()) this.sprayDate.set(this.date()!);
        const drivers = this.people.drivers();
        if (drivers.length === 1) this.driverSel.set(drivers[0].id);
        if (this.farmerId()) {
          this.farmer.set(await this.people.farmer(this.farmerId()!));
          await this.loadPlots(this.farmerId()!);
          if (this.plotId()) this.plotSel.set(this.plotId()!);
        }
      }
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async onFarmer(f: Doc<Farmer> | null): Promise<void> {
    this.farmer.set(f);
    this.plotSel.set('');
    this.plots.set([]);
    this.planned.set([]);
    if (f) await this.loadPlots(f.id);
  }

  private async loadPlots(farmerId: string): Promise<void> {
    if (!this.existing()) {
      this.sprays
        .plannedForFarmer(farmerId)
        .then((l) => this.farmer()?.id === farmerId && this.planned.set(l))
        .catch(() => this.planned.set([]));
    }
    const p = await this.people.plots(farmerId);
    this.plots.set(p);
    if (p.length === 1 && !this.plotSel()) this.plotSel.set(p[0].id);
  }

  back(): void {
    this.location.back();
  }

  num(v: unknown): number | null {
    const n = Number(v);
    return v === '' || v == null || !isFinite(n) ? null : Math.max(0, n);
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    const f = this.farmer();
    const p = this.plot();
    if (!f || !p || !this.sprayDate() || this.guntha() <= 0) return;
    const season = this.ratesSvc.openSeason();
    if (!season) {
      this.ui.toast('season.noneOpen');
      return;
    }
    const d = this.people.drivers().find((x) => x.id === this.driverSel());
    const e = this.existing();
    const v: SprayInput = {
      farmerId: f.id,
      farmerName: f.name,
      village: f.village,
      plotId: p.id,
      plotName: p.name,
      driverId: d?.id ?? null,
      driverName: d?.name ?? '',
      date: this.sprayDate(),
      seasonId: e?.seasonId ?? season.id,
      plants: p.plants || 0,
      guntha: this.guntha(),
      rate: this.rateUsed(),
      amount: this.money().amount,
      driverRate: this.driverRateUsed(),
      driverAmount: this.money().driverAmount,
      water: this.water(),
      repeatDays: this.repeatDays(),
      medicine: this.medicine().trim(),
      note: this.note().trim(),
      status: this.status(),
    };
    this.busy.set(true);
    try {
      // Same plot already sprayed (Done) on this day? Probably a double entry → ask first.
      if (!e && v.status === 'done') {
        const dup = await this.sprays.doneOn(p.id, v.date).catch(() => null);
        if (dup && !(await this.ui.confirm({ title: 'sf.dupTitle', message: 'sf.dupMsg', params: { plot: p.name, amount: formatInr(dup.amount) }, ok: 'sf.saveAgain' }))) return;
      }
      if (v.medicine) saveMedicine(v.medicine);
      const r = await this.sprays.saveSpray(v, e?.id, this.alsoNext() ? { days: this.repeatDays() } : undefined, this.replaces()?.id);
      this.ui.saved(r);
      if (e || this.farmerId()) this.location.back();
      else await this.router.navigate(['/owner/farmers', f.id], { replaceUrl: true });
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.busy.set(false);
    }
  }

  async remove(): Promise<void> {
    const e = this.existing();
    if (!e || !(await this.ui.confirmDelete(`${e.farmerName} · ${e.plotName}`))) return;
    try {
      await this.sprays.deleteSpray(e);
      this.ui.toast('common.deleted');
      this.location.back();
    } catch (err) {
      this.ui.error(err);
    }
  }
}

const MED_KEY = 'sprayHisab.medicines';
const DEFAULT_MEDICINES = ['बुरशीनाशक', 'कीटकनाशक', 'बोर्डो मिश्रण', 'सल्फर', 'कॉपर ऑक्सीक्लोराईड'];

function loadMedicines(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(MED_KEY) ?? 'null');
    return Array.isArray(v) && v.length ? v : DEFAULT_MEDICINES;
  } catch {
    return DEFAULT_MEDICINES;
  }
}

/** Most-recent-first list of medicine names (max 20), kept on this device. */
function saveMedicine(m: string): void {
  try {
    const list = [m, ...loadMedicines().filter((x) => x !== m)].slice(0, 20);
    localStorage.setItem(MED_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}
