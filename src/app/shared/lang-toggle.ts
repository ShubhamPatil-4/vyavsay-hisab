import { Component, inject } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { LangService } from '../core/lang.service';
import { Lang } from '../core/models';

@Component({
  selector: 'app-lang-toggle',
  imports: [MatButtonToggleModule],
  template: `
    <mat-button-toggle-group
      class="lang-toggle"
      [value]="lang.lang()"
      (change)="lang.set($event.value)"
      hideSingleSelectionIndicator
      aria-label="Language / भाषा"
    >
      <mat-button-toggle value="mr" lang="mr">मराठी</mat-button-toggle>
      <mat-button-toggle value="en" lang="en">EN</mat-button-toggle>
    </mat-button-toggle-group>
  `,
  styles: `
    .lang-toggle {
      height: 36px;
      align-items: center;
      font-size: 14px;
      --mat-button-toggle-height: 36px;
    }
  `,
})
export class LangToggle {
  readonly lang = inject(LangService);
  protected readonly langs: Lang[] = ['mr', 'en'];
}
