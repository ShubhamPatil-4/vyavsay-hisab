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
  templateUrl: './page-shell.html',
  styleUrl: './page-shell.scss',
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
