import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MOBILE_RE } from '../core/auth.service';
import { Doc, Driver, Farmer } from '../core/models';
import { PeopleService } from '../core/people.service';
import { UiService } from '../shared/ui.service';
import { FieldError } from '../shared/field-error';
import { InitialsPipe } from '../shared/pipes';
import { AppButton } from '../shared/button';

export interface PersonFormData {
  kind: 'farmer' | 'driver';
  person?: Doc<Farmer> | Doc<Driver> | null;
  /** Existing village names for suggestions. */
  villages?: string[];
}

/** id of the saved record; open = caller should open its detail page. */
export interface PersonFormResult {
  id: string;
  open: boolean;
}

/** Add / edit a farmer or a driver (records only — they do not log in). */
@Component({
  selector: 'app-person-form',
  imports: [AppButton, 
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatAutocompleteModule,
    MatProgressBarModule,
    TranslocoPipe,
    FieldError,
    InitialsPipe,
  ],
  templateUrl: './farmer-form.html',
  styleUrl: './farmer-form.scss',
})
export class PersonForm {
  readonly data = inject<PersonFormData>(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);
  private people = inject(PeopleService);
  private ui = inject(UiService);
  private ref = inject(MatDialogRef<PersonForm, PersonFormResult>);
  readonly busy = signal(false);
  readonly dup = signal<Doc<Farmer> | null>(null);
  readonly editing = !!this.data.person;
  readonly title = this.editing
    ? this.data.kind === 'farmer'
      ? 'farmer.edit'
      : 'driver.edit'
    : this.data.kind === 'farmer'
      ? 'farmer.add'
      : 'driver.add';
  /** Last record created in this dialog (for "save & add another"). */
  private lastId: string | null = null;

  readonly form = this.fb.nonNullable.group({
    name: [this.data.person?.name ?? '', [Validators.required, Validators.maxLength(60)]],
    village: [
      (this.data.person as Farmer | undefined)?.village ?? '',
      this.data.kind === 'farmer' ? [Validators.required, Validators.maxLength(60)] : [],
    ],
    mobile: [this.data.person?.mobile ?? '', [Validators.pattern(MOBILE_RE)]],
  });
  private value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly name = computed(() => (this.value().name ?? '').trim());
  readonly village = computed(() => (this.value().village ?? '').trim());
  readonly mobile = computed(() => this.value().mobile ?? '');
  readonly villageOptions = computed(() => {
    const q = this.village().toLowerCase();
    return (this.data.villages ?? []).filter((v) => !q || v.toLowerCase().includes(q)).slice(0, 8);
  });

  constructor() {
    // A different name/village clears the duplicate warning.
    this.form.valueChanges.subscribe(() => this.dup.set(null));
  }

  /** Same name + village already exists? (farmer only, one small prefix query) */
  private async findDuplicate(): Promise<Doc<Farmer> | null> {
    if (this.data.kind !== 'farmer') return null;
    const name = this.name().toLowerCase();
    const village = this.village().toLowerCase();
    const list = await this.people.searchFarmers(name, 10);
    return list.find((f) => f.id !== this.data.person?.id && f.nameLower === name && f.villageLower === village) ?? null;
  }

  async save(open: boolean): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      if (!this.dup()) {
        const d = await this.findDuplicate();
        if (d) {
          this.dup.set(d); // second click on Save = save anyway
          return;
        }
      }
      const v = this.form.getRawValue();
      const id =
        this.data.kind === 'farmer'
          ? await this.people.saveFarmer(v, this.data.person?.id)
          : await this.people.saveDriver(v, this.data.person?.id);
      this.ui.saved();
      if (open || this.editing) {
        this.ref.close({ id, open: open && !this.editing && this.data.kind === 'farmer' });
      } else {
        // save & add another: keep the village, clear the rest
        this.lastId = id;
        this.form.reset({ name: '', village: v.village, mobile: '' });
        this.dup.set(null);
      }
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  close(): void {
    this.ref.close(this.lastId ? { id: this.lastId, open: false } : undefined);
  }
}
