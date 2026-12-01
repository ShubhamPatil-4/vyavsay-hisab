import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { CalcResult } from '../core/calc.service';
import { RatesService } from '../core/rates.service';
import { GunthaPipe, InrPipe } from '../shared/pipes';
import { KpiCard, KpiGrid } from '../shared/kpi';

/** Live result cards: guntha, acre, amount, driver, profit, water (+ formula line). */
@Component({
  selector: 'app-calc-result',
  imports: [TranslocoPipe, GunthaPipe, InrPipe, KpiCard, KpiGrid],
  templateUrl: './calc-result.html',
  styleUrl: './calc-result.scss',
})
export class CalcResultCards {
  readonly rates = inject(RatesService);
  readonly result = input.required<CalcResult>();
  readonly showFormula = input(false);
  /** Overrides (e.g. locked amounts of a saved spray). */
  readonly amount = input<number | null>(null);
  readonly driverAmount = input<number | null>(null);
  readonly profit = input<number | null>(null);
}
