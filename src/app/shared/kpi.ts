import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';

export type KpiColor = 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'teal';
export type KpiTone = 'gave' | 'got' | null;

/**
 * One KPI / stat card used everywhere (dashboard, reports, farmers, farmer & driver detail, calculator).
 * `label` is a Transloco key; `value` and `sub` are already-formatted strings (use the inr / guntha pipes).
 */
@Component({
  selector: 'app-kpi',
  imports: [MatIconModule, TranslocoPipe],
  template: `
    <div class="stat" [class.gave]="tone() === 'gave'" [class.got]="tone() === 'got'" [class.compact]="compact()">
      @if (icon()) {
        <span class="stat-icon" [class]="color()"><mat-icon>{{ icon() }}</mat-icon></span>
      }
      <div>
        <div class="label">{{ label() | transloco: labelParams() }}</div>
        <div class="value">{{ value() }}</div>
        @if (sub()) {
          <div class="sub">{{ sub() }}</div>
        }
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .stat {
      height: 100%;
      box-sizing: border-box;
    }
    .stat.compact {
      padding: 10px 12px;
    }
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly labelParams = input<Record<string, unknown>>({});
  readonly value = input<string | number | null | undefined>('');
  readonly sub = input<string | null | undefined>('');
  readonly icon = input<string>('');
  readonly color = input<KpiColor>('blue');
  readonly tone = input<KpiTone>(null);
  readonly compact = input(false);
}

/**
 * Grid for KPI cards. cols = fixed columns on desktop (4 → 2 on tablet), or 'auto' (fill by min width).
 * Phones always get 2 per row (see global .kpi-grid rules in styles.scss).
 */
@Component({
  selector: 'app-kpi-grid',
  template: `<ng-content />`,
  host: { class: 'kpi-grid', '[attr.data-cols]': 'cols()' },
})
export class KpiGrid {
  readonly cols = input<2 | 3 | 4 | 6 | 'auto'>('auto');
}

export const KPI = [KpiCard, KpiGrid] as const;
