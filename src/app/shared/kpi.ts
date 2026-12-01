import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { KpiGrid } from './kpi-grid';

export { KpiGrid };

export type KpiColor = 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'teal';
export type KpiTone = 'gave' | 'got' | null;

/**
 * One KPI / stat card used everywhere (dashboard, reports, farmers, farmer & driver detail, calculator).
 * `label` is a Transloco key; `value` and `sub` are already-formatted strings (use the inr / guntha pipes).
 */
@Component({
  selector: 'app-kpi',
  imports: [MatIconModule, TranslocoPipe],
  templateUrl: './kpi.html',
  styleUrl: './kpi.scss',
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

export const KPI = [KpiCard, KpiGrid] as const;
