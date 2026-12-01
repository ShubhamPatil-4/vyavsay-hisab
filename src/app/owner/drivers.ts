import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { BalanceService } from '../core/balance.service';
import { PeopleService } from '../core/people.service';
import { PageShell } from '../shared/page-shell';
import { InitialsPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { PersonForm } from './farmer-form';
import { AppButton } from '../shared/button';

@Component({
  selector: 'app-drivers',
  imports: [AppButton, RouterLink, MatIconModule, TranslocoPipe, PageShell, InitialsPipe, InrPipe],
  templateUrl: './drivers.html',
  styleUrl: './drivers.scss',
})
export class Drivers implements OnInit {
  readonly people = inject(PeopleService);
  private balance = inject(BalanceService);
  private ui = inject(UiService);
  readonly loading = signal(true);
  readonly bal = signal<Record<string, number>>({});

  async ngOnInit(): Promise<void> {
    try {
      const list = await this.people.loadDrivers(true);
      this.loading.set(false);
      await Promise.all(
        list.map(async (d) => {
          const b = await this.balance.driver(d.id);
          this.bal.update((m) => ({ ...m, [d.id]: b.balance }));
        }),
      );
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async add(): Promise<void> {
    if (await this.ui.open(PersonForm, { kind: 'driver' })) await this.ngOnInit();
  }
}
