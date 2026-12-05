import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../core/auth.service';
import { UsersService } from '../core/users.service';
import { ThemeService } from '../core/theme.service';
import { LangToggle } from '../shared/lang-toggle';
import { InitialsPipe } from '../shared/pipes';
import { UiService } from '../shared/ui.service';

interface MoreLink {
  path: string;
  icon: string;
  label: string;
  tone: 'green' | 'orange' | 'blue' | 'red';
  admin?: boolean;
}

/** Phone "More" tab: every screen that is not in the bottom bar, as one plain list. */
@Component({
  selector: 'app-more',
  imports: [RouterLink, MatIconModule, TranslocoPipe, LangToggle, InitialsPipe],
  templateUrl: './more.html',
  styleUrl: './more.scss',
})
export class More {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private ui = inject(UiService);

  readonly users = inject(UsersService);
  private readonly allLinks: MoreLink[] = [
    { path: '/owner/sprays', icon: 'water_drop', label: 'nav.sprays', tone: 'blue' },
    { path: '/owner/payments', icon: 'payments', label: 'nav.payments', tone: 'green' },
    { path: '/owner/drivers', icon: 'agriculture', label: 'nav.drivers', tone: 'orange' },
    { path: '/owner/reports', icon: 'bar_chart', label: 'nav.reports', tone: 'blue' },
    { path: '/owner/calculator', icon: 'calculate', label: 'nav.calculator', tone: 'orange' },
    { path: '/owner/settings', icon: 'settings', label: 'nav.settings', tone: 'green', admin: true },
  ];

  /** Settings is admin-only. */
  readonly links = computed(() => this.allLinks.filter((l) => !l.admin || this.users.isAdmin()));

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
