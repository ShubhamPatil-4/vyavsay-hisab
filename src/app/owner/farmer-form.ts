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
  imports: [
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
  template: `
    <div class="dlg-head">
      <span class="dlg-icon"><mat-icon>{{ data.kind === 'farmer' ? (editing ? 'edit' : 'person_add') : 'agriculture' }}</mat-icon></span>
      <div class="dlg-titles">
        <h2>{{ title | transloco }}</h2>
        <p class="muted small">{{ (data.kind === 'farmer' ? 'pf.farmerHint' : 'pf.driverHint') | transloco }}</p>
      </div>
      <button mat-icon-button type="button" (click)="close()" [attr.aria-label]="'common.cancel' | transloco"><mat-icon>close</mat-icon></button>
    </div>
    @if (busy()) {
      <mat-progress-bar mode="indeterminate" />
    }
    <form [formGroup]="form" (ngSubmit)="save(true)">
      <mat-dialog-content>
        <!-- live preview card -->
        <div class="preview">
          <span class="avatar">{{ (name() || '?') | initials }}</span>
          <span class="pv-text">
            <strong>{{ name() || (data.kind === 'farmer' ? 'pf.namePh' : 'pf.driverNamePh') | transloco }}</strong>
            <small class="muted">
              @if (data.kind === 'farmer') {
                {{ village() || ('farmer.village' | transloco) }}
              }
              @if (mobile()) {
                · +91 {{ mobile() }}
              }
            </small>
          </span>
        </div>

        <div class="fields">
          <mat-form-field>
            <mat-label>{{ (data.kind === 'farmer' ? 'pf.farmerName' : 'pf.driverName') | transloco }}</mat-label>
            <mat-icon matPrefix class="pre">person</mat-icon>
            <input matInput formControlName="name" maxlength="60" autocomplete="off" cdkFocusInitial />
            <mat-error><app-field-error [control]="form.controls.name" /></mat-error>
          </mat-form-field>

          @if (data.kind === 'farmer') {
            <mat-form-field>
              <mat-label>{{ 'farmer.village' | transloco }}</mat-label>
              <mat-icon matPrefix class="pre">location_on</mat-icon>
              <input matInput formControlName="village" maxlength="60" autocomplete="off" [matAutocomplete]="vAuto" />
              <mat-autocomplete #vAuto="matAutocomplete">
                @for (v of villageOptions(); track v) {
                  <mat-option [value]="v"><mat-icon>location_on</mat-icon>{{ v }}</mat-option>
                }
              </mat-autocomplete>
              <mat-error><app-field-error [control]="form.controls.village" /></mat-error>
            </mat-form-field>
          }

          <mat-form-field floatLabel="always">
            <mat-label>{{ 'auth.mobile' | transloco }}</mat-label>
            <mat-icon matPrefix class="pre">call</mat-icon>
            <span matTextPrefix class="cc">+91&nbsp;</span>
            <input matInput formControlName="mobile" type="tel" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="98XXXXXXXX" />
            <mat-hint>{{ 'pf.mobileHint' | transloco }}</mat-hint>
            <mat-hint align="end">{{ mobile().length }}/10</mat-hint>
            <mat-error><app-field-error [control]="form.controls.mobile" kind="mobile" /></mat-error>
          </mat-form-field>
        </div>

        @if (dup(); as d) {
          <div class="dup" role="alert">
            <mat-icon>warning</mat-icon>
            <span>{{ 'pf.duplicate' | transloco: { name: d.name, village: d.village } }}</span>
          </div>
        }
      </mat-dialog-content>

      <mat-dialog-actions>
        <button mat-button type="button" (click)="close()">{{ 'common.cancel' | transloco }}</button>
        <span class="spacer"></span>
        @if (!editing) {
          <button mat-stroked-button type="button" (click)="save(false)" [disabled]="busy()">
            <mat-icon>add</mat-icon>{{ 'pf.saveAnother' | transloco }}
          </button>
        }
        <button mat-flat-button type="submit" [disabled]="busy()">
          <mat-icon>check</mat-icon>{{ (dup() ? 'pf.saveAnyway' : editing ? 'common.save' : data.kind === 'farmer' ? 'pf.saveOpen' : 'common.save') | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .dlg-head {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 18px 16px 8px 22px;
    }
    .dlg-icon {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: var(--app-accent-soft);
      color: var(--app-accent);
    }
    .dlg-titles {
      flex: 1 1 auto;
      min-width: 0;
      h2 {
        margin: 0;
        font-size: 20px;
      }
      p {
        margin: 0;
      }
    }
    .preview {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      margin: 4px 0 16px;
      border-radius: 14px;
      background: var(--card-bg);
      border: 1px dashed var(--card-border);
    }
    .pv-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .fields {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .pre {
      color: var(--app-muted);
      margin: 0 4px 0 8px;
    }
    .cc {
      color: var(--app-muted);
      font-variant-numeric: tabular-nums;
    }
    .dup {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 12px;
      background: #fff4cc;
      color: #3a2b00;
      font-size: 14px;
    }
    mat-dialog-actions {
      padding: 8px 20px 16px;
    }
  `,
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
