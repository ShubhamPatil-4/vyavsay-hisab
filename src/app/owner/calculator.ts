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
  templateUrl: './calculator.html',
  styleUrl: './calculator.scss',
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

