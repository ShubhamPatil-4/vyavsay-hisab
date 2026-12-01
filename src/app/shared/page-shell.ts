import { Component, input } from '@angular/core';
import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';

/** Page header (title, optional back button, actions slot) + content. */
@Component({
  selector: 'app-page-shell',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe],
  template: `
    <header class="page-head">
      @if (back()) {
        <button mat-icon-button type="button" (click)="goBack()" [attr.aria-label]="'common.back' | transloco" class="no-print">
          <mat-icon>arrow_back</mat-icon>
        </button>
      }
      <div class="titles">
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p class="muted">{{ subtitle() }}</p>
        }
      </div>
      <div class="actions no-print"><ng-content select="[actions]" /></div>
    </header>
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" class="page-loader" />
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .page-head {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
    }
    .titles {
      flex: 1 1 200px;
      min-width: 0;
      h1 {
        margin: 0;
      }
      p {
        margin: 0;
      }
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      &:empty {
        display: none;
      }
    }
    .page-loader {
      margin-bottom: 8px;
    }
  `,
})
export class PageShell {
  readonly title = input('');
  readonly subtitle = input<string | null | undefined>('');
  readonly back = input(false);
  readonly loading = input(false);
  private location = inject(Location);

  goBack(): void {
    this.location.back();
  }
}
