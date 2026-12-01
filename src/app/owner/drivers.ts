import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { BalanceService } from '../core/balance.service';
import { PeopleService } from '../core/people.service';
import { PageShell } from '../shared/page-shell';
import { InitialsPipe, InrPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';
import { PersonForm } from './farmer-form';

@Component({
  selector: 'app-drivers',
  imports: [RouterLink, MatButtonModule, MatIconModule, TranslocoPipe, PageShell, InitialsPipe, InrPipe],
  template: `
    <app-page-shell [title]="'nav.drivers' | transloco" [loading]="loading()">
      <button actions mat-flat-button (click)="add()"><mat-icon>person_add</mat-icon>{{ 'driver.add' | transloco }}</button>
      <div class="list">
        @for (d of people.drivers(); track d.id) {
          <a class="card drow" [routerLink]="['/owner/drivers', d.id]">
            <span class="avatar">{{ d.name | initials }}</span>
            <span class="who"><strong>{{ d.name }}</strong><small class="muted">{{ d.mobile }}</small></span>
            @if (bal()[d.id] !== undefined) {
              <span class="bal">
                <small class="muted">{{ 'driver.toPay' | transloco }}</small>
                <strong class="num" [class.gave]="bal()[d.id] > 0">{{ bal()[d.id] | inr }}</strong>
              </span>
            }
          </a>
        } @empty {
          @if (!loading()) {
            <p class="empty">{{ 'driver.none' | transloco }}</p>
          }
        }
      </div>
    </app-page-shell>
  `,
  styles: `
    .list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
      gap: 10px;
    }
    .drow {
      display: flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }
    .who {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .bal {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
  `,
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
