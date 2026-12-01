import { Component, inject } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { LangService } from '../core/lang.service';
import { Lang } from '../core/models';

@Component({
  selector: 'app-lang-toggle',
  imports: [MatButtonToggleModule],
  templateUrl: './lang-toggle.html',
  styleUrl: './lang-toggle.scss',
})
export class LangToggle {
  readonly lang = inject(LangService);
  protected readonly langs: Lang[] = ['mr', 'en'];
}
