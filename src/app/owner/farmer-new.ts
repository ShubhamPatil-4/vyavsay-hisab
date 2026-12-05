import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MOBILE_RE } from '../core/auth.service';
import { CalcService } from '../core/calc.service';
import { Doc, Farmer } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { FieldError } from '../shared/field-error';
import { GunthaPipe, InitialsPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

type AreaMode = 'plants' | 'direct';

/**
 * Full-page "Add farmer" with a farm look: green banner (namaste farmer + 3-step tracker),
 * farmer details, the first plot (area by plants × spacing OR guntha directly), live summary,
 * then straight on to "Add spray" for that farmer and plot (a spray always needs a plot).
 * Editing a farmer still uses the PersonForm dialog.
 */
@Component({
  selector: 'app-farmer-new',
  imports: [AppButton, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe, FieldError, GunthaPipe, InrPipe, InitialsPipe],
  templateUrl: './farmer-new.html',
  styleUrl: './farmer-new.scss',
})
export class FarmerNew {
  private fb = inject(FormBuilder);
  private people = inject(PeopleService);
  private calcSvc = inject(CalcService);
  private rates = inject(RatesService);
  private ui = inject(UiService);
  private router = inject(Router);
  private location = inject(Location);

  readonly busy = signal(false);
  readonly dup = signal<Doc<Farmer> | null>(null);
  readonly plotError = signal<string | null>(null);
  /** How the area is entered — only that option's fields are shown and used. */
  readonly mode = signal<AreaMode>('plants');

  readonly farmer = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    village: ['', [Validators.required, Validators.maxLength(60)]],
    mobile: ['', [Validators.pattern(MOBILE_RE)]],
  });
  readonly plot = this.fb.group({
    name: ['', [Validators.maxLength(40)]],
    plants: [null as number | null, [Validators.min(0)]],
    rowFt: [null as number | null, [Validators.min(0)]],
    plantFt: [null as number | null, [Validators.min(0)]],
    gunthaDirect: [null as number | null, [Validators.min(0)]],
  });

  private fv = toSignal(this.farmer.valueChanges, { initialValue: this.farmer.getRawValue() });
  private fStatus = toSignal(this.farmer.statusChanges, { initialValue: this.farmer.status });
  readonly pv = toSignal(this.plot.valueChanges, { initialValue: this.plot.value });
  readonly name = computed(() => (this.fv().name ?? '').trim());
  readonly village = computed(() => (this.fv().village ?? '').trim());
  readonly mobile = computed(() => this.fv().mobile ?? '');

  /** Plot values actually used, according to the chosen area mode. */
  private readonly area = computed(() => {
    const p = this.pv();
    return this.mode() === 'plants'
      ? { plants: Number(p.plants) || 0, rowFt: Number(p.rowFt) || 0, plantFt: Number(p.plantFt) || 0, gunthaDirect: null }
      : { plants: 0, rowFt: 0, plantFt: 0, gunthaDirect: Number(p.gunthaDirect) || null };
  });
  readonly calc = computed(() => this.calcSvc.calc(this.area(), this.rates.rates()));
  /** Anything typed in the plot section? */
  private readonly plotTouched = computed(() => {
    const a = this.area();
    return !!(this.pv().name?.trim() || a.plants || a.rowFt || a.plantFt || a.gunthaDirect);
  });
  readonly farmerDone = computed(() => this.fStatus() === 'VALID' && !!this.name());
  readonly plotDone = computed(() => !!this.pv().name?.trim() && this.calc().guntha > 0);

  constructor() {
    void this.rates.load();
    this.farmer.controls.name.valueChanges.subscribe(() => this.dup.set(null));
    this.farmer.controls.village.valueChanges.subscribe(() => this.dup.set(null));
    this.plot.valueChanges.subscribe(() => this.plotError.set(null));
  }

  setMode(m: AreaMode): void {
    this.mode.set(m);
    this.plotError.set(null);
  }

  /** Same name + village already exists? (one small prefix query) */
  private async findDuplicate(): Promise<Doc<Farmer> | null> {
    const name = this.name().toLowerCase();
    const village = this.village().toLowerCase();
    const list = await this.people.searchFarmers(name, 10);
    return list.find((f) => f.nameLower === name && f.villageLower === village) ?? null;
  }

  /** The plot is needed to go on to a spray; with "Save only" it is saved only if filled in. */
  private plotOk(required: boolean): boolean {
    if (!required && !this.plotTouched()) return true;
    if (!this.plot.value.name?.trim()) {
      this.plot.controls.name.setErrors({ required: true });
      this.plot.markAllAsTouched();
      this.plotError.set(required ? 'fn.needPlot' : null);
      return false;
    }
    if (this.plot.invalid) {
      this.plot.markAllAsTouched();
      return false;
    }
    if (this.calc().guntha <= 0) {
      this.plotError.set('plot.needArea');
      return false;
    }
    return true;
  }

  /** Phone: the problem may be off-screen — bring the first error into view. */
  private showFirstError(): void {
    setTimeout(() => {
      const el = document.querySelector('app-farmer-new .mat-form-field-invalid, app-farmer-new .form-error, app-farmer-new .dup');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (el?.querySelector('input') as HTMLInputElement | null)?.focus({ preventScroll: true });
    });
  }

  /**
   * "Save & add spray" (and Enter in a field). This form has no [formGroup] (two groups: farmer + plot),
   * so Angular's ngSubmit never fires — handle the native submit and stop the browser from reloading the page.
   */
  onSubmit(e: Event): void {
    e.preventDefault();
    if (!this.busy()) void this.save(true);
  }

  async save(toSpray: boolean): Promise<void> {
    const farmerOk = this.farmer.valid;
    if (!farmerOk) this.farmer.markAllAsTouched();
    const plotOk = this.plotOk(toSpray);
    if (!farmerOk || !plotOk) {
      this.showFirstError();
      return;
    }

    this.busy.set(true);
    try {
      if (!this.dup()) {
        // Only a convenience check: if it cannot run (offline), just save.
        const d = await this.findDuplicate().catch(() => null);
        if (d) {
          this.dup.set(d);
          const go = await this.ui.confirm({
            title: 'fn.dupTitle',
            message: 'fn.dupMsg',
            params: { name: d.name, village: d.village },
            ok: 'pf.saveAnyway',
          });
          if (!go) {
            this.showFirstError();
            return;
          }
        }
      }
      const farmerId = await this.people.saveFarmer(this.farmer.getRawValue());
      let plotId: string | null = null;
      if (this.plotTouched()) {
        plotId = await this.people.savePlot({ farmerId, name: this.plot.value.name ?? '', ...this.area() });
      }
      this.ui.saved();
      // replaceUrl: "back" from the next page returns to where Add farmer was opened, not to this empty form
      if (toSpray) {
        await this.router.navigate(['/owner/spray/new'], { queryParams: { farmerId, plotId }, replaceUrl: true });
      } else {
        await this.router.navigate(['/owner/farmers', farmerId], { replaceUrl: true });
      }
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  cancel(): void {
    this.location.back();
  }
}
