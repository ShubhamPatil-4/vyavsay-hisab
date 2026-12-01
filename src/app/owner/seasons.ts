import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { DbService, orderBy } from '../core/db.service';
import { todayStr } from '../core/date.util';
import { Doc, Season } from '../core/models';
import { RatesService, defaultSeasonName } from '../core/rates.service';
import { PageShell } from '../shared/page-shell';
import { ShortDatePipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';

/** Start / close seasons. A closed season's sprays and payments are read-only (also enforced by rules). */
@Component({
  selector: 'app-seasons',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, TranslocoPipe, PageShell, ShortDatePipe],
  template: `
    <app-page-shell [title]="'nav.seasons' | transloco" [loading]="loading()">
      @let open = rates.openSeason();
      @if (open) {
        <div class="card stack">
          <h2>{{ 'season.current' | transloco: { name: open.name } }}</h2>
          <p class="muted">{{ 'season.started' | transloco }}: {{ open.start | sdate }}</p>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>{{ 'season.endDate' | transloco }}</mat-label>
              <input matInput type="date" [(ngModel)]="endDate" [min]="open.start" />
            </mat-form-field>
          </div>
          <p class="muted small">{{ 'season.closeHint' | transloco }}</p>
          <div><button mat-flat-button class="btn-gave" (click)="close()"><mat-icon>lock</mat-icon>{{ 'season.close' | transloco }}</button></div>
        </div>
      } @else {
        <div class="card stack">
          <h2>{{ 'season.start' | transloco }}</h2>
          <p class="muted">{{ 'season.offHint' | transloco }}</p>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>{{ 'common.name' | transloco }}</mat-label>
              <input matInput [(ngModel)]="name" maxlength="40" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'season.startDate' | transloco }}</mat-label>
              <input matInput type="date" [(ngModel)]="startDate" />
            </mat-form-field>
          </div>
          <div><button mat-flat-button class="btn-got" (click)="start()" [disabled]="!name.trim() || !startDate"><mat-icon>play_arrow</mat-icon>{{ 'season.start' | transloco }}</button></div>
        </div>
      }
      <h2 class="mt">{{ 'season.all' | transloco }}</h2>
      <div class="list">
        @for (s of seasons(); track s.id) {
          <div class="card srow">
            <strong>{{ s.name }}</strong>
            <span class="muted">{{ s.start | sdate }} – {{ s.end ? (s.end | sdate) : ('season.ongoing' | transloco) }}</span>
            <span class="badge" [class.got]="s.status === 'open'">{{ 'season.status.' + s.status | transloco }}</span>
          </div>
        }
      </div>
    </app-page-shell>
  `,
  styles: `
    .mt {
      margin-top: 20px;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .srow {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 16px;
    }
  `,
})
export class Seasons implements OnInit {
  readonly rates = inject(RatesService);
  private db = inject(DbService);
  private ui = inject(UiService);
  readonly seasons = signal<Doc<Season>[]>([]);
  readonly loading = signal(false);
  name = defaultSeasonName();
  startDate = todayStr();
  endDate = todayStr();

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  private async reload(): Promise<void> {
    this.loading.set(true);
    try {
      await this.rates.loadSeason();
      this.seasons.set(await this.db.list<Season>(this.db.q('seasons', orderBy('start', 'desc'))));
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async start(): Promise<void> {
    try {
      await this.rates.startSeason(this.name.trim(), this.startDate);
      this.ui.saved();
      await this.reload();
    } catch (e) {
      this.ui.error(e);
    }
  }

  async close(): Promise<void> {
    const s = this.rates.openSeason();
    if (!s) return;
    const ok = await this.ui.confirm({ title: 'season.closeTitle', message: 'season.closeMsg', params: { name: s.name }, ok: 'season.close', danger: true });
    if (!ok) return;
    try {
      await this.rates.closeSeason(s.id, this.endDate);
      this.ui.saved();
      await this.reload();
    } catch (e) {
      this.ui.error(e);
    }
  }
}
