import { Component, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Cursor } from '../core/db.service';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { monthEnd, monthStart } from '../core/date.util';
import { Doc, Farmer, Spray, SprayStatus } from '../core/models';
import { PeopleService } from '../core/people.service';
import { RatesService } from '../core/rates.service';
import { SprayService } from '../core/spray.service';
import { DateRange } from '../shared/date-range';
import { FarmerPicker } from '../shared/farmer-picker';
import { PageShell } from '../shared/page-shell';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { UiService } from '../shared/ui.service';

@Component({
  selector: 'app-sprays',
  imports: [RouterLink, MatFormFieldModule, MatSelectModule, MatButtonModule, MatIconModule, TranslocoPipe, DateRange, FarmerPicker, PageShell, ResponsiveTable],
  template: `
    <app-page-shell [title]="'nav.sprays' | transloco">
      <a actions mat-flat-button class="btn-gave" routerLink="/owner/spray/new"><mat-icon>add</mat-icon>{{ 'spray.add' | transloco }}</a>
      <div class="form-grid filters card">
        <app-date-range [(from)]="from" [(to)]="to" />
        <app-farmer-picker [(value)]="farmer" [required]="false" />
        <mat-form-field>
          <mat-label>{{ 'spray.driver' | transloco }}</mat-label>
          <mat-select [value]="driverId()" (valueChange)="driverId.set($event)">
            <mat-option value="">{{ 'common.all' | transloco }}</mat-option>
            @for (d of people.drivers(); track d.id) {
              <mat-option [value]="d.id">{{ d.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field>
          <mat-label>{{ 'spray.status' | transloco }}</mat-label>
          <mat-select [value]="status()" (valueChange)="status.set($event)">
            <mat-option value="">{{ 'common.all' | transloco }}</mat-option>
            <mat-option value="planned">{{ 'spray.statuses.planned' | transloco }}</mat-option>
            <mat-option value="done">{{ 'spray.statuses.done' | transloco }}</mat-option>
          </mat-select>
        </mat-form-field>
      </div>
      <ng-template #actionsTpl let-s>
        @if (s.status === 'planned' && s.seasonId === rates.openSeason()?.id) {
          <button mat-stroked-button class="got" (click)="markDone(s)"><mat-icon>check</mat-icon>{{ 'driver.done' | transloco }}</button>
        }
        <button mat-icon-button (click)="edit(s)" [attr.aria-label]="'common.edit' | transloco"><mat-icon>edit</mat-icon></button>
      </ng-template>
      <app-responsive-table
        [columns]="cols"
        [rows]="rows()"
        [loading]="loading()"
        [hasMore]="hasMore()"
        [rowActions]="actionsTpl"
        [clickable]="true"
        (rowClick)="edit($event)"
        (loadMore)="load(true)"
        emptyKey="spray.none"
      />
    </app-page-shell>
  `,
  styles: `
    .filters {
      margin-bottom: 12px;
      padding-bottom: 4px;
    }
  `,
})
export class Sprays implements OnInit {
  readonly people = inject(PeopleService);
  readonly rates = inject(RatesService);
  private sprays = inject(SprayService);
  private ui = inject(UiService);
  private router = inject(Router);

  readonly from = signal(monthStart());
  readonly to = signal(monthEnd());
  readonly farmer = signal<Doc<Farmer> | null>(null);
  readonly driverId = signal('');
  readonly status = signal<SprayStatus | ''>('');
  readonly rows = signal<Doc<Spray>[]>([]);
  readonly loading = signal(false);
  readonly hasMore = signal(false);
  private last: Cursor | null = null;

  readonly cols: Col<Doc<Spray>>[] = [
    { key: 'date', label: 'common.date', type: 'date', primary: true },
    { key: 'farmerName', label: 'spray.farmer', primary: true },
    { key: 'plotName', label: 'spray.plot' },
    { key: 'driverName', label: 'spray.driver' },
    { key: 'guntha', label: 'plot.guntha', type: 'guntha' },
    { key: 'medicine', label: 'spray.medicine' },
    { key: 'amount', label: 'common.amount', type: 'inr', cls: () => 'gave' },
    { key: 'driverAmount', label: 'calc.driver', type: 'inr' },
    { key: 'status', label: 'spray.status', type: 'key', keyPrefix: 'spray.statuses.', cls: (s) => (s.status === 'done' ? 'got' : '') },
  ];

  constructor() {
    effect(() => {
      this.from();
      this.to();
      this.farmer();
      this.driverId();
      this.status();
      untracked(() => void this.load());
    });
  }

  ngOnInit(): void {
    void this.people.loadDrivers();
  }

  async load(more = false): Promise<void> {
    this.loading.set(true);
    try {
      const p = await this.sprays.spraysPage(
        { from: this.from(), to: this.to(), farmerId: this.farmer()?.id, driverId: this.driverId(), status: this.status() },
        more ? this.last : null,
      );
      this.rows.update((r) => (more ? [...r, ...p.rows] : p.rows));
      this.last = p.last;
      this.hasMore.set(p.hasMore);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  edit(s: Doc<Spray>): void {
    void this.router.navigate(['/owner/spray', s.id]);
  }

  async markDone(s: Doc<Spray>): Promise<void> {
    if (!(await this.ui.confirm({ title: 'spray.markDoneTitle', message: 'spray.markDoneMsg', params: { name: s.farmerName, plot: s.plotName }, ok: 'driver.done' }))) return;
    try {
      this.ui.saved(await this.sprays.markDone(s));
      await this.load();
    } catch (e) {
      this.ui.error(e);
    }
  }
}
