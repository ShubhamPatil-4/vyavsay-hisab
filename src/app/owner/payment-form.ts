import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { todayStr } from '../core/date.util';
import { Doc, Farmer, Payment, PaymentType } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { FarmerPicker } from '../shared/farmer-picker';
import { DateField } from '../shared/date-field';
import { FieldError } from '../shared/field-error';
import { UiService } from '../shared/ui.service';

export interface PaymentFormData {
  type?: PaymentType;
  personId?: string;
  personName?: string;
  payment?: Doc<Payment>;
  /** Suggested amount (e.g. current balance). */
  amount?: number;
}

/** "YOU GOT ₹" (farmer-in) or driver payment (driver-out). */
@Component({
  selector: 'app-payment-form',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatButtonToggleModule,
    TranslocoPipe,
    FarmerPicker,
    DateField,
    FieldError,
  ],
  template: `
    <h2 mat-dialog-title [class.got]="type() === 'farmer-in'">
      {{ (type() === 'farmer-in' ? 'payment.youGot' : 'payment.driverPay') | transloco }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content class="stack">
        @if (!fixedPerson) {
          <mat-button-toggle-group [value]="type()" (change)="setType($event.value)">
            <mat-button-toggle value="farmer-in">{{ 'payment.type.farmer-in' | transloco }}</mat-button-toggle>
            <mat-button-toggle value="driver-out">{{ 'payment.type.driver-out' | transloco }}</mat-button-toggle>
          </mat-button-toggle-group>
          @if (type() === 'farmer-in') {
            <app-farmer-picker [(value)]="farmer" [touched]="submitted()" />
          } @else {
            <mat-form-field>
              <mat-label>{{ 'spray.driver' | transloco }}</mat-label>
              <mat-select formControlName="driverId">
                @for (d of people.drivers(); track d.id) {
                  <mat-option [value]="d.id">{{ d.name }}</mat-option>
                }
              </mat-select>
              <mat-error>{{ 'err.required' | transloco }}</mat-error>
            </mat-form-field>
          }
        } @else {
          <p><strong>{{ data.personName }}</strong></p>
        }
        @if (closed()) {
          <p class="form-error">{{ 'season.closedReadOnly' | transloco }}</p>
        }
        <div class="form-grid">
          <mat-form-field>
            <mat-label>{{ 'common.amount' | transloco }} (₹)</mat-label>
            <input matInput formControlName="amount" type="number" inputmode="numeric" min="1" />
            <mat-error><app-field-error [control]="form.controls.amount" /></mat-error>
          </mat-form-field>
          <app-date-field [value]="form.controls.date.value" (valueChange)="form.controls.date.setValue($event)" [showError]="submitted()" />
          <mat-form-field>
            <mat-label>{{ 'payment.mode' | transloco }}</mat-label>
            <mat-select formControlName="mode">
              <mat-option value="cash">{{ 'payment.modes.cash' | transloco }}</mat-option>
              <mat-option value="upi">{{ 'payment.modes.upi' | transloco }}</mat-option>
              <mat-option value="bank">{{ 'payment.modes.bank' | transloco }}</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>{{ 'common.note' | transloco }}</mat-label>
            <input matInput formControlName="note" maxlength="200" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (data.payment && !closed()) {
          <button mat-button type="button" class="gave" (click)="remove()">{{ 'common.delete' | transloco }}</button>
        }
        <span class="spacer"></span>
        <button mat-button type="button" mat-dialog-close>{{ 'common.cancel' | transloco }}</button>
        <button mat-flat-button type="submit" [class.btn-got]="type() === 'farmer-in'" [disabled]="busy() || closed()">
          {{ 'common.save' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class PaymentForm implements OnInit {
  readonly data = inject<PaymentFormData>(MAT_DIALOG_DATA) ?? {};
  readonly people = inject(PeopleService);
  private rates = inject(RatesService);
  private sprays = inject(SprayService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  private ref = inject(MatDialogRef<PaymentForm, boolean>);

  readonly fixedPerson = !!(this.data.personId || this.data.payment);
  readonly type = signal<PaymentType>(this.data.payment?.type ?? this.data.type ?? 'farmer-in');
  readonly farmer = signal<Doc<Farmer> | null>(null);
  readonly busy = signal(false);
  readonly submitted = signal(false);
  readonly closed = computed(() => {
    const p = this.data.payment;
    return !!p && p.seasonId !== this.rates.openSeason()?.id;
  });

  readonly form = this.fb.nonNullable.group({
    amount: [this.data.payment?.amount ?? (this.data.amount && this.data.amount > 0 ? this.data.amount : (null as number | null)), [Validators.required, Validators.min(1)]],
    date: [this.data.payment?.date ?? todayStr(), Validators.required],
    mode: [this.data.payment?.mode ?? 'cash'],
    note: [this.data.payment?.note ?? ''],
    driverId: [''],
  });

  ngOnInit(): void {
    void this.people.loadDrivers();
  }

  setType(t: PaymentType): void {
    this.type.set(t);
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    let personId = this.data.payment?.personId ?? this.data.personId ?? '';
    let personName = this.data.payment?.personName ?? this.data.personName ?? '';
    if (!this.fixedPerson) {
      if (this.type() === 'farmer-in') {
        const f = this.farmer();
        if (!f) return;
        personId = f.id;
        personName = f.name;
      } else {
        const d = this.people.drivers().find((x) => x.id === this.form.controls.driverId.value);
        if (!d) {
          this.form.controls.driverId.setErrors({ required: true });
          this.form.controls.driverId.markAsTouched();
          return;
        }
        personId = d.id;
        personName = d.name;
      }
    }
    const season = this.rates.openSeason();
    if (!season) {
      this.ui.toast('season.noneOpen');
      return;
    }
    this.busy.set(true);
    try {
      const v = this.form.getRawValue();
      const r = await this.sprays.savePayment(
        {
          type: this.type(),
          personId,
          personName,
          date: v.date,
          seasonId: this.data.payment?.seasonId ?? season.id,
          amount: Number(v.amount),
          mode: v.mode,
          note: v.note.trim(),
        },
        this.data.payment?.id,
      );
      this.ui.saved(r);
      this.ref.close(true);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  async remove(): Promise<void> {
    if (!this.data.payment || !(await this.ui.confirmDelete(this.data.payment.personName))) return;
    try {
      await this.sprays.deletePayment(this.data.payment.id);
      this.ui.toast('common.deleted');
      this.ref.close(true);
    } catch (e) {
      this.ui.error(e);
    }
  }
}
