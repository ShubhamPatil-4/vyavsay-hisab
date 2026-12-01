import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalcService } from '../core/calc.service';
import { Doc, Plot } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { FieldError } from '../shared/field-error';
import { GunthaPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

export interface PlotFormData {
  farmerId: string;
  plot?: Doc<Plot>;
}

@Component({
  selector: 'app-plot-form',
  imports: [AppButton, ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, TranslocoPipe, FieldError, GunthaPipe, InrPipe],
  templateUrl: './plot-form.html',
  styleUrl: './plot-form.scss',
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
