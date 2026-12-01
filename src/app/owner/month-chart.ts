import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { formatInr } from '../shared/pipes';

export interface MonthPoint {
  key: string;
  label: string;
  amount: number;
  driverAmount: number;
  profit: number;
  sprays: number;
}

/** ₹ 1.2L / ₹ 12k — compact Indian amounts for axis ticks and bar totals. */
export function compactInr(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${+(v / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `₹${+(v / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${+(v / 1e3).toFixed(1)}k`;
  return `₹${Math.round(v)}`;
}

const H = 260;
const PAD = { l: 52, r: 8, t: 26, b: 28 };

/**
 * Stacked monthly bars: profit (slot 1, blue) + driver cost (slot 2, orange) = farmer amount.
 * Thin bars, 4px rounded top, 2px surface gap between segments, recessive grid,
 * total label on each bar, legend, hover tooltip, and a visually-hidden data table.
 */
@Component({
  selector: 'app-month-chart',
  imports: [TranslocoPipe],
  template: `
    <div class="legend" aria-hidden="true">
      <span><i class="sw s1"></i>{{ 'chart.profit' | transloco }}</span>
      <span><i class="sw s2"></i>{{ 'chart.driverCost' | transloco }}</span>
      <span class="muted">{{ 'chart.totalHint' | transloco }}</span>
    </div>
    <div class="plot" (mouseleave)="hover.set(-1)">
      <svg [attr.viewBox]="'0 0 ' + W() + ' ' + H" [attr.height]="H" role="img" [attr.aria-label]="'dash.last6' | transloco">
        @for (t of ticks(); track t.v) {
          <line class="grid" [attr.x1]="PAD.l" [attr.x2]="W() - PAD.r" [attr.y1]="t.y" [attr.y2]="t.y" />
          <text class="tick" [attr.x]="PAD.l - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.label }}</text>
        }
        @for (b of bars(); track b.key; let i = $index) {
          <!-- hit target: full column -->
          <rect class="hit" [attr.x]="b.cx - b.slot / 2" [attr.y]="PAD.t" [attr.width]="b.slot" [attr.height]="H - PAD.t - PAD.b"
                (mouseenter)="hover.set(i)" (click)="hover.set(i)" />
          @if (b.hProfit > 0) {
            <path class="s1" [class.dim]="hover() >= 0 && hover() !== i" [attr.d]="seg(b.x, b.yProfit, b.w, b.hProfit, b.hDriver <= 0)" />
          }
          @if (b.hDriver > 0) {
            <path class="s2" [class.dim]="hover() >= 0 && hover() !== i" [attr.d]="seg(b.x, b.yDriver, b.w, b.hDriver, true)" />
          }
          @if (b.amount > 0) {
            <text class="total" [attr.x]="b.cx" [attr.y]="b.yTop - 6" text-anchor="middle">{{ compact(b.amount) }}</text>
          }
          <text class="xlab" [attr.x]="b.cx" [attr.y]="H - 8" text-anchor="middle">{{ b.label }}</text>
        }
        <line class="base" [attr.x1]="PAD.l" [attr.x2]="W() - PAD.r" [attr.y1]="H - PAD.b" [attr.y2]="H - PAD.b" />
      </svg>
      @if (hover() >= 0 && bars()[hover()]; as b) {
        <div class="tip" [style.left.px]="tipX(b.cx)" role="status">
          <strong>{{ b.label }}</strong>
          <div><i class="sw s1"></i>{{ 'chart.profit' | transloco }} <b>{{ inr(b.profit) }}</b></div>
          <div><i class="sw s2"></i>{{ 'chart.driverCost' | transloco }} <b>{{ inr(b.driverAmount) }}</b></div>
          <div class="tot">{{ 'dash.farmerAmount' | transloco }} <b>{{ inr(b.amount) }}</b></div>
          <div class="muted">{{ 'dash.spraysDone' | transloco }}: {{ b.sprays }}</div>
        </div>
      }
    </div>
    <table class="cdk-visually-hidden">
      <caption>{{ 'dash.last6' | transloco }}</caption>
      <tr><th>{{ 'report.month' | transloco }}</th><th>{{ 'dash.farmerAmount' | transloco }}</th><th>{{ 'chart.driverCost' | transloco }}</th><th>{{ 'chart.profit' | transloco }}</th></tr>
      @for (p of data(); track p.key) {
        <tr><td>{{ p.label }}</td><td>{{ inr(p.amount) }}</td><td>{{ inr(p.driverAmount) }}</td><td>{{ inr(p.profit) }}</td></tr>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
      --s1: #257de0;
      --s2: #f47230;
    }
    :host-context(html.dark-theme) {
      --s1: #338ced;
      --s2: #e76624;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      font-size: 13px;
      color: var(--app-muted);
      margin-bottom: 6px;
      span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }
    .sw {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 3px;
      &.s1 {
        background: var(--s1);
      }
      &.s2 {
        background: var(--s2);
      }
    }
    .plot {
      position: relative;
    }
    svg {
      width: 100%;
      height: 260px;
      display: block;
      overflow: visible;
    }
    .grid {
      stroke: var(--app-border);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    .base {
      stroke: var(--app-muted);
      stroke-width: 1;
      opacity: 0.5;
      vector-effect: non-scaling-stroke;
    }
    .tick,
    .xlab {
      fill: var(--app-muted);
      font-size: 11px;
    }
    .total {
      fill: var(--app-text);
      font-size: 11px;
      font-weight: 600;
    }
    path.s1 {
      fill: var(--s1);
    }
    path.s2 {
      fill: var(--s2);
    }
    path {
      transition: opacity 0.12s;
    }
    /* marks and labels let the pointer through to the full-column hit target */
    path,
    text,
    line {
      pointer-events: none;
    }
    path.dim {
      opacity: 0.35;
    }
    .hit {
      fill: transparent;
      cursor: pointer;
    }
    .tip {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      min-width: 170px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--app-surface);
      border: 1px solid var(--app-border);
      box-shadow: 0 6px 20px rgb(0 0 0 / 14%);
      font-size: 13px;
      pointer-events: none;
      z-index: 2;
      div {
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      b {
        margin-left: auto;
        padding-left: 12px;
      }
      .tot {
        border-top: 1px solid var(--app-border);
        margin-top: 4px;
        padding-top: 4px;
      }
    }
  `,
})
export class MonthChart {
  readonly data = input.required<MonthPoint[]>();
  readonly hover = signal(-1);
  /** Real pixel width of the chart (so text is never stretched). */
  readonly W = signal(640);
  readonly H = H;
  readonly PAD = PAD;

  private readonly max = computed(() => {
    const m = Math.max(0, ...this.data().map((d) => d.amount));
    if (m <= 0) return 1000;
    const step = niceStep(m / 4);
    return Math.ceil(m / step) * step;
  });

  private y(v: number): number {
    return H - PAD.b - (v / this.max()) * (H - PAD.t - PAD.b);
  }

  readonly ticks = computed(() => {
    const max = this.max();
    return [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: max * f, y: this.y(max * f), label: compactInr(max * f) }));
  });

  readonly bars = computed(() => {
    const d = this.data();
    const slot = (this.W() - PAD.l - PAD.r) / Math.max(1, d.length);
    const w = Math.min(36, slot * 0.5);
    return d.map((p, i) => {
      const cx = PAD.l + slot * i + slot / 2;
      const profit = Math.max(0, p.profit);
      const base = H - PAD.b;
      const yProfit = this.y(profit);
      const yTop = this.y(p.amount);
      const gap = profit > 0 && p.driverAmount > 0 ? 2 : 0; // 2px surface gap between segments
      return {
        ...p,
        cx,
        slot,
        w,
        x: cx - w / 2,
        yProfit,
        hProfit: base - yProfit,
        yDriver: yTop,
        hDriver: yProfit - yTop - gap,
        yTop,
      };
    });
  });

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const ro = new ResizeObserver(([e]) => this.W.set(Math.max(280, Math.round(e.contentRect.width))));
      ro.observe(el);
      destroy.onDestroy(() => ro.disconnect());
    });
  }

  /** Keep the tooltip inside the chart. */
  tipX(cx: number): number {
    return Math.min(Math.max(cx, 95), this.W() - 95);
  }

  /** Rect path with 4px rounded top corners only when it is the top segment. */
  seg(x: number, y: number, w: number, h: number, roundTop: boolean): string {
    const r = roundTop ? Math.min(4, h, w / 2) : 0;
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  compact = compactInr;
  inr = formatInr;
}

function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
