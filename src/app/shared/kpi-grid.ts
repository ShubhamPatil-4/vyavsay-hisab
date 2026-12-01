import { Component, input } from '@angular/core';

/**
 * Grid for KPI cards. cols = fixed columns on desktop (4 → 2 on tablet), or 'auto' (fill by min width).
 * Phones always get 2 per row (see global .kpi-grid rules in styles.scss).
 */
@Component({
  selector: 'app-kpi-grid',
  templateUrl: './kpi-grid.html',
  host: { class: 'kpi-grid', '[attr.data-cols]': 'cols()' },
})
export class KpiGrid {
  readonly cols = input<2 | 3 | 4 | 6 | 'auto'>('auto');
}
