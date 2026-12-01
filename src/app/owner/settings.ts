import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MOBILE_RE } from '../core/auth.service';
import { ExportService } from '../core/export.service';
import { DEFAULT_RATES, Rates } from '../core/models';
import { RatesService } from '../core/rates.service';
import { FieldError } from '../shared/field-error';
import { PageShell } from '../shared/page-shell';
import { UiService } from '../shared/ui.service';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe, FieldError, PageShell],
  template: `
    <app-page-shell [title]="'nav.settings' | transloco">
      <form class="card section" [formGroup]="ratesForm" (ngSubmit)="saveRates()">
        <h2>{{ 'settings.rates' | transloco }}</h2>
        <p class="muted small">{{ 'settings.ratesHint' | transloco }}</p>
        <div class="form-grid">
          @for (f of rateFields; track f.key) {
            <mat-form-field>
              <mat-label>{{ 'settings.r.' + f.key | transloco }}</mat-label>
              <input matInput type="number" [attr.inputmode]="f.decimal ? 'decimal' : 'numeric'" [formControlName]="f.key" [min]="f.min" [step]="f.step" />
              <mat-hint>{{ 'settings.default' | transloco }}: {{ defaults[f.key] }}</mat-hint>
              <mat-error><app-field-error [control]="ratesForm.controls[f.key]" /></mat-error>
            </mat-form-field>
          }
        </div>
        <div class="actions"><button mat-flat-button type="submit" [disabled]="busy()">{{ 'common.save' | transloco }}</button></div>
      </form>

      <form class="card section" [formGroup]="appForm" (ngSubmit)="saveApp()">
        <h2>{{ 'settings.business' | transloco }}</h2>
        <div class="form-grid">
          <mat-form-field>
            <mat-label>{{ 'settings.businessName' | transloco }}</mat-label>
            <input matInput formControlName="businessName" maxlength="60" />
            <mat-error><app-field-error [control]="appForm.controls.businessName" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'settings.ownerMobile' | transloco }}</mat-label>
            <input matInput formControlName="ownerMobile" type="tel" inputmode="numeric" maxlength="10" />
            <mat-error><app-field-error [control]="appForm.controls.ownerMobile" kind="mobile" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'settings.upiId' | transloco }}</mat-label>
            <input matInput formControlName="upiId" maxlength="60" autocapitalize="none" placeholder="name@bank" />
            <mat-error><app-field-error [control]="appForm.controls.upiId" /></mat-error>
          </mat-form-field>
        </div>
        <div class="actions"><button mat-flat-button type="submit" [disabled]="busy()">{{ 'common.save' | transloco }}</button></div>
      </form>

      <div class="card section">
        <h2>{{ 'settings.backup' | transloco }}</h2>
        <p class="muted small">{{ 'settings.backupHint' | transloco }}</p>
        @if (backingUp()) {
          <mat-progress-bar mode="indeterminate" />
        }
        <div class="actions">
          <button mat-flat-button (click)="backup()" [disabled]="backingUp()"><mat-icon>download</mat-icon>{{ 'settings.backupBtn' | transloco }}</button>
        </div>
      </div>
    </app-page-shell>
  `,
  styles: `
    .section {
      margin-bottom: 16px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
  `,
})
export class Settings implements OnInit {
  private fb = inject(FormBuilder);
  private rates = inject(RatesService);
  private exporter = inject(ExportService);
  private ui = inject(UiService);
  readonly busy = signal(false);
  readonly backingUp = signal(false);
  readonly defaults = DEFAULT_RATES;

  readonly rateFields: { key: keyof Rates; min: number; step: number; decimal?: boolean }[] = [
    { key: 'rate', min: 0, step: 1, decimal: true },
    { key: 'driverRate', min: 0, step: 1, decimal: true },
    { key: 'sqftPerGuntha', min: 1, step: 1 },
    { key: 'waterMult', min: 0, step: 0.1, decimal: true },
    { key: 'waterFactor', min: 0, step: 0.001, decimal: true },
    { key: 'pumpExtra', min: 0, step: 1, decimal: true },
    { key: 'repeatDays', min: 1, step: 1 },
  ];

  readonly ratesForm = this.fb.nonNullable.group({
    rate: [DEFAULT_RATES.rate, [Validators.required, Validators.min(0)]],
    driverRate: [DEFAULT_RATES.driverRate, [Validators.required, Validators.min(0)]],
    sqftPerGuntha: [DEFAULT_RATES.sqftPerGuntha, [Validators.required, Validators.min(1)]],
    waterMult: [DEFAULT_RATES.waterMult, [Validators.required, Validators.min(0)]],
    waterFactor: [DEFAULT_RATES.waterFactor, [Validators.required, Validators.min(0)]],
    pumpExtra: [DEFAULT_RATES.pumpExtra, [Validators.required, Validators.min(0)]],
    repeatDays: [DEFAULT_RATES.repeatDays, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  readonly appForm = this.fb.nonNullable.group({
    businessName: ['', [Validators.required, Validators.maxLength(60)]],
    ownerMobile: ['', [Validators.pattern(MOBILE_RE)]],
    upiId: ['', [Validators.pattern(/^$|^[\w.\-]{2,}@[a-zA-Z]{2,}$/)]],
  });

  async ngOnInit(): Promise<void> {
    await this.rates.load();
    this.ratesForm.setValue(this.rates.rates());
    const a = this.rates.app();
    this.appForm.setValue({ businessName: a?.businessName ?? '', ownerMobile: a?.ownerMobile ?? '', upiId: a?.upiId ?? '' });
  }

  async saveRates(): Promise<void> {
    if (this.ratesForm.invalid) {
      this.ratesForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const v = this.ratesForm.getRawValue();
      const r: Rates = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])) as unknown as Rates;
      await this.rates.saveRates(r);
      this.ui.toast('settings.ratesSaved');
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  async saveApp(): Promise<void> {
    if (this.appForm.invalid) {
      this.appForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const v = this.appForm.getRawValue();
      await this.rates.saveApp({ businessName: v.businessName.trim(), ownerMobile: v.ownerMobile.trim(), upiId: v.upiId.trim() });
      this.ui.saved();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  async backup(): Promise<void> {
    if (!(await this.ui.confirm({ title: 'settings.backup', message: 'settings.backupConfirm', ok: 'settings.backupBtn' }))) return;
    this.backingUp.set(true);
    try {
      const n = await this.exporter.backup();
      this.ui.toast('settings.backupDone', { n });
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.backingUp.set(false);
    }
  }
}
