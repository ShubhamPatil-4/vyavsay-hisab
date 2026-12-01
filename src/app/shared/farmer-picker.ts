import { Component, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subject, debounceTime, switchMap, from, catchError, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Doc, Farmer } from '../core/models';
import { PeopleService } from '../core/people.service';

/** Autocomplete farmer search (prefix on name/village, max 20 results — no full collection load). */
@Component({
  selector: 'app-farmer-picker',
  imports: [FormsModule, MatAutocompleteModule, MatFormFieldModule, MatInputModule, MatIconModule, TranslocoPipe],
  template: `
    <mat-form-field>
      <mat-label>{{ 'spray.farmer' | transloco }}</mat-label>
      <mat-icon matPrefix>person</mat-icon>
      <input
        matInput
        [ngModel]="text()"
        (ngModelChange)="onText($event)"
        [matAutocomplete]="auto"
        [disabled]="disabled()"
        autocomplete="off"
        (focus)="onText(text())"
      />
      <mat-autocomplete #auto="matAutocomplete" (optionSelected)="pick($event.option.value)">
        @for (f of options(); track f.id) {
          <mat-option [value]="f">{{ f.name }} · <span class="muted">{{ f.village }}</span></mat-option>
        }
      </mat-autocomplete>
      @if (required() && touched() && !value()) {
        <mat-error>{{ 'err.required' | transloco }}</mat-error>
      }
    </mat-form-field>
  `,
})
export class FarmerPicker {
  private people = inject(PeopleService);
  readonly value = model<Doc<Farmer> | null>(null);
  readonly disabled = input(false);
  readonly required = input(true);
  readonly touched = input(false);
  readonly options = signal<Doc<Farmer>[]>([]);
  readonly text = signal('');
  private q$ = new Subject<string>();

  constructor() {
    this.q$
      .pipe(
        debounceTime(250),
        switchMap((q) => from(this.people.searchFarmers(q, 15)).pipe(catchError(() => of([])))),
        takeUntilDestroyed(),
      )
      .subscribe((r) => this.options.set(r));
    // Show the selected farmer's name when the value is set from outside (e.g. edit form loads).
    effect(() => {
      const v = this.value();
      if (v && untracked(this.text) !== v.name) this.text.set(v.name);
    });
  }


  onText(v: unknown): void {
    if (typeof v !== 'string') return;
    this.text.set(v);
    if (this.value() && v !== this.value()!.name) this.value.set(null);
    this.q$.next(v);
  }

  pick(f: Doc<Farmer>): void {
    this.value.set(f);
    this.text.set(f.name);
  }
}
