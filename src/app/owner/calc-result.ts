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
  template: `
    @let r = result();
    <app-kpi-grid>
      <app-kpi icon="square_foot" color="teal" label="plot.guntha" [value]="r.guntha | guntha" />
      <app-kpi icon="landscape" color="blue" label="calc.acre" [value]="r.acre | guntha" />
      <app-kpi icon="receipt_long" color="red" tone="gave" label="calc.amount" [value]="amount() ?? r.amount | inr" />
      <app-kpi icon="agriculture" color="purple" label="calc.driver" [value]="driverAmount() ?? r.driverAmount | inr" />
      <app-kpi icon="trending_up" color="green" tone="got" label="calc.profit" [value]="profit() ?? r.profit | inr" />
      <app-kpi icon="water_drop" color="blue" label="spray.water" [value]="r.water | guntha" />
    </app-kpi-grid>
    @if (showFormula()) {
      @let rt = rates.rates();
      <p class="muted small formula">
        @if (r.direct) {
          {{ 'calc.formulaDirect' | transloco: { g: (r.guntha | guntha), rate: rt.rate, amount: (r.amount | inr), drate: rt.driverRate, damount: (r.driverAmount | inr) } }}
        } @else {
          {{
            'calc.formula'
              | transloco
                : {
                    spacing: r.spacing,
                    area: r.areaSqft,
                    sqft: rt.sqftPerGuntha,
                    g: (r.guntha | guntha),
                    rate: rt.rate,
                    amount: (r.amount | inr),
                    drate: rt.driverRate,
                    damount: (r.driverAmount | inr),
                  }
          }}
        }
        {{ 'calc.formulaWater' | transloco: { mult: rt.waterMult, factor: rt.waterFactor, extra: rt.pumpExtra, water: r.water } }}
      </p>
    }
  `,
  styles: `
    .formula {
      overflow-wrap: anywhere;
    }
  `,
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
