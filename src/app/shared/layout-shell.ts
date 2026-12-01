import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../core/auth.service';
import { RatesService } from '../core/rates.service';
import { ThemeService } from '../core/theme.service';
import { ScreenService } from './screen.service';
import { LangToggle } from './lang-toggle';
import { UiService } from './ui.service';
import { InitialsPipe } from './pipes';
import { environment } from '../../environments/environment';

export interface NavItem {
  path: string;
  icon: string;
  label: string;
  /** Shown in the phone bottom bar (max 4 + "More"). */
  bottom?: boolean;
  exact?: boolean;
}

@Component({
  selector: 'app-layout-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatTooltipModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatListModule,
    MatDividerModule,
    TranslocoPipe,
    LangToggle,
    InitialsPipe,
  ],
  templateUrl: './layout-shell.html',
  styleUrl: './layout-shell.scss',
})
export class LayoutShell {
  readonly demo = environment.demo;
  readonly theme = inject(ThemeService);
  readonly screen = inject(ScreenService);
  readonly auth = inject(AuthService);
  readonly rates = inject(RatesService);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly nav = toSignal(this.route.data.pipe(map((d) => (d['nav'] ?? []) as NavItem[])), { initialValue: [] as NavItem[] });
  readonly bottomItems = computed(() => {
    const all = this.nav();
    return all.length <= 5 ? all : all.filter((n) => n.bottom).slice(0, 4);
  });
  readonly moreItems = computed(() => {
    const all = this.nav();
    return all.length <= 5 ? [] : all.filter((n) => !this.bottomItems().includes(n));
  });
  readonly moreActive = computed(() => {
    this.url();
    return this.moreItems().some((n) => this.router.isActive(n.path, { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' }));
  });
  private url = toSignal(this.router.events.pipe(map(() => this.router.url)), { initialValue: this.router.url });

  readonly title = computed(() => this.rates.app()?.businessName || '');

  async changePassword(): Promise<void> {
    const { ChangePassword } = await import('../auth/change-password');
    await this.ui.open(ChangePassword);
  }

  logout(): Promise<void> {
    return this.auth.logout();
  }
}
