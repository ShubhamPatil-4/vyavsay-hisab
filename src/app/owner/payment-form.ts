import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { BalanceService } from '../core/balance.service';
import { todayStr } from '../core/date.util';
import { Doc, Farmer, Payment, PayMode, PaymentType } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { FarmerPicker } from '../shared/farmer-picker';
import { DateField } from '../shared/date-field';
import { FieldError } from '../shared/field-error';
import { InitialsPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

export interface PaymentFormData {
  type?: PaymentType;
  personId?: string;
  personName?: string;
  payment?: Doc<Payment>;
  /** Suggested amount (e.g. current balance). */
  amount?: number;
}

const MODES: { value: PayMode; icon: string }[] = [
  { value: 'cash', icon: 'payments' },
  { value: 'upi', icon: 'qr_code_2' },
  { value: 'bank', icon: 'account_balance' },
];

/**
 * "You got ₹" from a farmer (farmer-in) or a payment to a driver (driver-out).
 * Shows who it is for, what is still pending (one tap fills the full amount) and what remains after saving.
 */
@Component({
  selector: 'app-payment-form',
  imports: [AppButton, 
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    TranslocoPipe,
    FarmerPicker,
    DateField,
    FieldError,
    InitialsPipe,
    InrPipe,
  ],
  templateUrl: './payment-form.html',
  styleUrl: './payment-form.scss',
})
export class PaymentForm implements OnInit {
  readonly data = inject<PaymentFormData>(MAT_DIALOG_DATA) ?? {};
  readonly people = inject(PeopleService);
  private rates = inject(RatesService);
  private sprays = inject(SprayService);
  private balances = inject(BalanceService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  private ref = inject(MatDialogRef<PaymentForm, boolean>);

  readonly modes = MODES;
  readonly fixedPerson = !!(this.data.personId || this.data.payment);
  readonly type = signal<PaymentType>(this.data.payment?.type ?? this.data.type ?? 'farmer-in');
  readonly isIn = computed(() => this.type() === 'farmer-in');
  readonly farmer = signal<Doc<Farmer> | null>(null);
  readonly busy = signal(false);
  readonly submitted = signal(false);
  /** Pending for the chosen person (farmer: still to collect; driver: still to pay). null = unknown. */
  readonly due = signal<number | null>(null);
  readonly closed = computed(() => {
    const p = this.data.payment;
    return !!p && p.seasonId !== this.rates.openSeason()?.id;
  });

  readonly form = this.fb.nonNullable.group({
    amount: [this.data.payment?.amount ?? (this.data.amount && this.data.amount > 0 ? this.data.amount : (null as number | null)), [Validators.required, Validators.min(1)]],
    date: [this.data.payment?.date ?? todayStr(), Validators.required],
    mode: [(this.data.payment?.mode ?? 'cash') as PayMode],
    note: [this.data.payment?.note ?? ''],
    driverId: [''],
  });
  private v = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly mode = computed(() => this.v().mode);
  readonly amountNum = computed(() => Number(this.v().amount) || 0);
  private readonly driverId = computed(() => this.v().driverId ?? '');

  /** Name shown in the person card. */
  readonly personName = computed(() => {
    if (this.fixedPerson) return this.data.payment?.personName ?? this.data.personName ?? '';
    if (this.isIn()) return this.farmer()?.name ?? '';
    return this.people.drivers().find((d) => d.id === this.driverId())?.name ?? '';
  });
  private readonly personId = computed(() => {
    if (this.fixedPerson) return this.data.payment?.personId ?? this.data.personId ?? '';
    return this.isIn() ? (this.farmer()?.id ?? '') : this.driverId();
  });
  /** Pending after this payment (new payments only). */
  readonly after = computed(() => {
    const d = this.due();
    if (d === null || this.data.payment || d <= 0 || this.amountNum() <= 0) return null;
    return Math.max(0, d - this.amountNum());
  });

  constructor() {
    // Load the pending balance whenever the person changes.
    effect(() => {
      const id = this.personId();
      const isIn = this.isIn();
      this.due.set(null);
      if (!id) return;
      void (isIn ? this.balances.farmer(id) : this.balances.driver(id))
        .then((b) => {
          if (this.personId() === id) this.due.set(b.balance);
        })
        .catch(() => {
          /* offline: just don't show it */
        });
    });
  }

  ngOnInit(): void {
    void this.people.loadDrivers();
  }

  setType(t: PaymentType): void {
    this.type.set(t);
  }

  fillDue(): void {
    const d = this.due();
    if (d && d > 0) this.form.controls.amount.setValue(d);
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
