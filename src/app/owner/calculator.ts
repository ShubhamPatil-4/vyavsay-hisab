import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalcService } from '../core/calc.service';
import { RatesService } from '../core/rates.service';
import { PageShell } from '../shared/page-shell';
import { CalcResultCards } from './calc-result';

@Component({
  selector: 'app-calculator',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatButtonToggleModule, TranslocoPipe, PageShell, CalcResultCards],
  template: `
    <app-page-shell [title]="'calc.title' | transloco">
      <div class="card">
        <mat-button-toggle-group [value]="mode()" (change)="mode.set($event.value)" class="mode">
          <mat-button-toggle value="plants">{{ 'calc.byPlants' | transloco }}</mat-button-toggle>
          <mat-button-toggle value="guntha">{{ 'calc.byGuntha' | transloco }}</mat-button-toggle>
        </mat-button-toggle-group>
        <div class="form-grid">
          @if (mode() === 'plants') {
            <mat-form-field>
              <mat-label>{{ 'plot.plants' | transloco }}</mat-label>
              <input matInput type="number" inputmode="numeric" min="0" [ngModel]="plants()" (ngModelChange)="plants.set(pos($event))" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'plot.rowFt' | transloco }}</mat-label>
              <input matInput type="number" inputmode="decimal" min="0" [ngModel]="rowFt()" (ngModelChange)="rowFt.set(pos($event))" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'plot.plantFt' | transloco }}</mat-label>
              <input matInput type="number" inputmode="decimal" min="0" [ngModel]="plantFt()" (ngModelChange)="plantFt.set(pos($event))" />
            </mat-form-field>
          } @else {
            <mat-form-field>
              <mat-label>{{ 'plot.guntha' | transloco }}</mat-label>
              <input matInput type="number" inputmode="decimal" min="0" [ngModel]="guntha()" (ngModelChange)="guntha.set(pos($event))" />
            </mat-form-field>
          }
        </div>
      </div>
      <app-calc-result [result]="result()" [showFormula]="true" />
    </app-page-shell>
  `,
  styles: `
    .mode {
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
  `,
})
export class Calculator {
  private calc = inject(CalcService);
  private rates = inject(RatesService);
  readonly mode = signal<'plants' | 'guntha'>('plants');
  readonly plants = signal<number | null>(null);
  readonly rowFt = signal<number | null>(null);
  readonly plantFt = signal<number | null>(null);
  readonly guntha = signal<number | null>(null);

  readonly result = computed(() =>
    this.calc.calc(
      this.mode() === 'plants'
        ? { plants: this.plants(), rowFt: this.rowFt(), plantFt: this.plantFt() }
        : { gunthaDirect: this.guntha() },
      this.rates.rates(),
    ),
  );

  pos(v: unknown): number | null {
    const n = Number(v);
    return v === '' || v == null || !isFinite(n) ? null : Math.max(0, n);
  }
}

