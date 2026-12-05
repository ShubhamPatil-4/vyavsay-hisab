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
import { UsersService } from '../core/users.service';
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
  /** Shown in the phone bottom bar. */
  bottom?: boolean;
  /** Only on phones (bottom bar) or only on tablet/desktop (side rail). */
  only?: 'phone' | 'wide';
  /** Shown to the admin only (e.g. Settings). */
  admin?: boolean;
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
  private users = inject(UsersService);
  private visible = computed(() => this.nav().filter((n) => !n.admin || this.users.isAdmin()));
  readonly railItems = computed(() => this.visible().filter((n) => n.only !== 'phone'));
  readonly bottomItems = computed(() => this.visible().filter((n) => n.bottom && n.only !== 'wide'));
  private url = toSignal(this.router.events.pipe(map(() => this.router.url)), { initialValue: this.router.url });
  /** Phone: full-screen khata pages (farmer ledger, You gave / You got) hide the bottom bar — they have their own buttons. */
  readonly hideBottom = computed(() => /^\/owner\/(farmers\/(?!new)[^/?#]+|spray\/|pay\/)/.test(this.url()));

  readonly title = computed(() => this.rates.app()?.businessName || '');

  async changePassword(): Promise<void> {
    const { ChangePassword } = await import('../auth/change-password');
    await this.ui.open(ChangePassword);
  }

  async recoveryEmail(): Promise<void> {
    const { RecoveryEmail } = await import('../auth/recovery-email');
    await this.ui.open(RecoveryEmail);
  }

  logout(): Promise<void> {
    return this.auth.logout();
  }
}
