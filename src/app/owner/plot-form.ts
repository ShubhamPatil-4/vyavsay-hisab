import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalcService } from '../core/calc.service';
import { Doc, Plot } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { FieldError } from '../shared/field-error';
import { GunthaPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';

export interface PlotFormData {
  farmerId: string;
  plot?: Doc<Plot>;
}

@Component({
  selector: 'app-plot-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, TranslocoPipe, FieldError, GunthaPipe, InrPipe],
  template: `
    <h2 mat-dialog-title>{{ (data.plot ? 'plot.edit' : 'plot.add') | transloco }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <div class="form-grid">
          <mat-form-field class="full">
            <mat-label>{{ 'plot.name' | transloco }}</mat-label>
            <input matInput formControlName="name" maxlength="40" />
            <mat-error><app-field-error [control]="form.controls.name" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'plot.plants' | transloco }}</mat-label>
            <input matInput formControlName="plants" type="number" inputmode="numeric" min="0" />
            <mat-error><app-field-error [control]="form.controls.plants" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'plot.rowFt' | transloco }}</mat-label>
            <input matInput formControlName="rowFt" type="number" inputmode="decimal" min="0" />
            <mat-error><app-field-error [control]="form.controls.rowFt" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'plot.plantFt' | transloco }}</mat-label>
            <input matInput formControlName="plantFt" type="number" inputmode="decimal" min="0" />
            <mat-error><app-field-error [control]="form.controls.plantFt" /></mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ 'plot.gunthaDirect' | transloco }}</mat-label>
            <input matInput formControlName="gunthaDirect" type="number" inputmode="decimal" min="0" />
            <mat-hint>{{ 'plot.gunthaDirectHint' | transloco }}</mat-hint>
            <mat-error><app-field-error [control]="form.controls.gunthaDirect" /></mat-error>
          </mat-form-field>
        </div>
        <p class="live">
          {{ 'plot.guntha' | transloco }}: <strong>{{ calc().guntha | guntha }}</strong> ·
          {{ 'calc.amount' | transloco }}: <strong>{{ calc().amount | inr }}</strong>
        </p>
        @if (noArea()) {
          <p class="form-error">{{ 'plot.needArea' | transloco }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button mat-flat-button type="submit" [disabled]="busy()">{{ 'common.save' | transloco }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .live {
      font-size: 16px;
      margin-top: 8px;
    }
  `,
})
export class PlotForm {
  readonly data = inject<PlotFormData>(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);
  private people = inject(PeopleService);
  private calcSvc = inject(CalcService);
  private rates = inject(RatesService);
  private ui = inject(UiService);
  private ref = inject(MatDialogRef<PlotForm, boolean>);
  readonly busy = signal(false);
  readonly noArea = signal(false);

  readonly form = this.fb.group({
    name: [this.data.plot?.name ?? '', [Validators.required, Validators.maxLength(40)]],
    plants: [this.data.plot?.plants ?? (null as number | null), [Validators.min(0)]],
    rowFt: [this.data.plot?.rowFt ?? (null as number | null), [Validators.min(0)]],
    plantFt: [this.data.plot?.plantFt ?? (null as number | null), [Validators.min(0)]],
    gunthaDirect: [this.data.plot?.gunthaDirect ?? (null as number | null), [Validators.min(0)]],
  });
  private value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly calc = computed(() => this.calcSvc.calc(this.value(), this.rates.rates()));

  async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.calc().guntha <= 0) {
      this.noArea.set(true);
      return;
    }
    this.busy.set(true);
    try {
      const v = this.form.getRawValue();
      await this.people.savePlot(
        {
          farmerId: this.data.farmerId,
          name: v.name ?? '',
          plants: v.plants ?? 0,
          rowFt: v.rowFt ?? 0,
          plantFt: v.plantFt ?? 0,
          gunthaDirect: v.gunthaDirect ?? null,
        },
        this.data.plot?.id,
      );
      this.ui.saved();
      this.ref.close(true);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
