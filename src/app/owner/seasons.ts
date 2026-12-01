import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { DbService, orderBy } from '../core/db.service';
import { todayStr } from '../core/date.util';
import { Doc, Season } from '../core/models';
import { RatesService, defaultSeasonName } from '../core/rates.service';
import { PageShell } from '../shared/page-shell';
import { ShortDatePipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

/** Start / close seasons. A closed season's sprays and payments are read-only (also enforced by rules). */
@Component({
  selector: 'app-seasons',
  imports: [AppButton, FormsModule, MatFormFieldModule, MatInputModule, MatIconModule, TranslocoPipe, PageShell, ShortDatePipe],
  templateUrl: './seasons.html',
  styleUrl: './seasons.scss',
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
