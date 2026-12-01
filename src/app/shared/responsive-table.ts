import {
  Component,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatPaginator, MatPaginatorIntl, MatPaginatorModule } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ScreenService } from './screen.service';
import { formatGuntha, formatInr } from './pipes';
import { shortDate } from '../core/date.util';

export type ColType = 'text' | 'inr' | 'date' | 'guntha' | 'num' | 'key';

export interface Col<T = any> {
  key: string;
  /** Transloco key for the header / card label. */
  label: string;
  type?: ColType;
  value?: (row: T) => unknown;
  /** CSS class(es) for the cell, e.g. 'gave' / 'got'. */
  cls?: (row: T) => string;
  /** Shown as the card title on phones. */
  primary?: boolean;
  /** For type 'key': prefix of the translation key (value appended). */
  keyPrefix?: string;
  align?: 'end';
}

/** Translated, Indian-formatted paginator labels. */
export function paginatorIntl(t: TranslocoService): MatPaginatorIntl {
  const p = new MatPaginatorIntl();
  const apply = () => {
    p.itemsPerPageLabel = t.translate('table.perPage');
    p.nextPageLabel = t.translate('table.next');
    p.previousPageLabel = t.translate('table.prev');
    p.firstPageLabel = t.translate('table.first');
    p.lastPageLabel = t.translate('table.last');
    p.getRangeLabel = (page, size, len) =>
      len === 0 ? `0 / 0` : `${page * size + 1}–${Math.min((page + 1) * size, len)} / ${len}`;
    p.changes.next();
  };
  t.langChanges$.subscribe(() => setTimeout(apply));
  apply();
  return p;
}

/**
 * One table for every list. Phones (< 600 px): a card per row with label/value pairs.
 * Tablet/desktop: mat-table with sticky header, sorting and pagination.
 * Server pagination is via the "Load more" button (loadMore output) — rows are appended by the parent.
 */
@Component({
  selector: 'app-responsive-table',
  imports: [NgTemplateOutlet, MatTableModule, MatSortModule, MatPaginatorModule, MatButtonModule, MatProgressBarModule, TranslocoPipe],
  providers: [{ provide: MatPaginatorIntl, useFactory: paginatorIntl, deps: [TranslocoService] }],
  templateUrl: './responsive-table.html',
  styleUrl: './responsive-table.scss',
})
export class ResponsiveTable<T extends { id?: string }> {
  readonly screen = inject(ScreenService);
  private t = inject(TranslocoService);

  readonly columns = input.required<Col<T>[]>();
  readonly rows = input<T[]>([]);
  readonly loading = input(false);
  readonly hasMore = input(false);
  readonly emptyKey = input('common.noData');
  /** Per-row action buttons (named rowActions so it never matches a page-shell [actions] slot). */
  readonly rowActions = input<TemplateRef<{ $implicit: T }> | null>(null);
  readonly pageSize = input(20);
  readonly clickable = input(false);
  /** Optional totals row (bold, sticky at the bottom of the table / last card on phones). */
  readonly footer = input<T | null>(null);
  /** Client-side paginator (turn off for short fixed tables like 12 months). */
  readonly paginate = input(true);

  readonly loadMore = output<void>();
  readonly rowClick = output<T>();

  readonly sort = viewChild(MatSort);
  readonly paginator = viewChild(MatPaginator);

  readonly ds = new MatTableDataSource<T>([]);
  readonly displayed = computed(() => [...this.columns().map((c) => c.key), ...(this.rowActions() ? ['__actions'] : [])]);
  readonly primaryCols = computed(() => this.columns().filter((c) => c.primary));
  readonly otherCols = computed(() => this.columns().filter((c) => !c.primary));

  constructor() {
    effect(() => {
      this.ds.data = this.rows();
    });
    effect(() => {
      const s = this.sort();
      const p = this.paginator();
      this.ds.sort = s ?? null;
      this.ds.paginator = p ?? null;
    });
    this.ds.sortingDataAccessor = (row, key) => {
      const c = this.columns().find((x) => x.key === key);
      const v = c ? this.raw(c, row) : (row as Record<string, unknown>)[key];
      return typeof v === 'number' ? v : String(v ?? '').toLowerCase();
    };
  }

  raw(c: Col<T>, row: T): unknown {
    return c.value ? c.value(row) : (row as Record<string, unknown>)[c.key];
  }

  text(c: Col<T>, row: T): string {
    const v = this.raw(c, row);
    switch (c.type) {
      case 'inr':
        return formatInr(v as number);
      case 'guntha':
        return formatGuntha(v as number);
      case 'date':
        return shortDate(v as string);
      case 'num':
        return v == null || v === '' ? '' : new Intl.NumberFormat('en-IN').format(Number(v));
      case 'key':
        return v ? this.t.translate((c.keyPrefix ?? '') + String(v)) : '';
      default:
        return v == null ? '' : String(v);
    }
  }

  isNum(c: Col<T>): boolean {
    return c.align === 'end' || c.type === 'inr' || c.type === 'guntha' || c.type === 'num';
  }

  track = (_: number, row: T) => row.id ?? row;
}
