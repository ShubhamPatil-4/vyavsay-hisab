import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe } from '@jsverse/transloco';
import { MOBILE_RE } from '../core/auth.service';
import { ExportService } from '../core/export.service';
import { DEFAULT_RATES, Doc, Rates, UserProfile } from '../core/models';
import { AuthService } from '../core/auth.service';
import { UsersService } from '../core/users.service';
import { Col, ResponsiveTable } from '../shared/responsive-table';
import { UserForm } from './user-form';
import { RatesService } from '../core/rates.service';
import { FieldError } from '../shared/field-error';
import { PageShell } from '../shared/page-shell';
import { UiService } from '../shared/ui.service';
import { AppButton } from '../shared/button';

@Component({
  selector: 'app-settings',
  imports: [AppButton, MatButtonModule, ResponsiveTable, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressBarModule, TranslocoPipe, FieldError, PageShell],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings implements OnInit {
  private fb = inject(FormBuilder);
  private rates = inject(RatesService);
  private exporter = inject(ExportService);
  private ui = inject(UiService);
  readonly usersSvc = inject(UsersService);
  readonly auth = inject(AuthService);
  readonly busy = signal(false);
  readonly users = signal<Doc<UserProfile>[]>([]);
  readonly usersLoading = signal(false);
  readonly userCols: Col<Doc<UserProfile>>[] = [
    { key: 'name', label: 'common.name', primary: true },
    { key: 'username', label: 'auth.username' },
    { key: 'role', label: 'users.role', type: 'key', keyPrefix: 'users.roles.', value: (u) => this.roleOf(u) },
    { key: 'active', label: 'users.status', value: (u) => (u.active ? '✓' : '✕'), cls: (u) => (u.active ? 'got' : 'gave') },
  ];

  /** main = did the setup (cannot be changed) · admin · user */
  roleOf(u: Doc<UserProfile>): 'main' | 'admin' | 'user' {
    return u.id === this.usersSvc.mainAdminUid() ? 'main' : u.admin ? 'admin' : 'user';
  }
  readonly backingUp = signal(false);
  readonly defaults = DEFAULT_RATES;

  readonly rateFields: { key: keyof Rates; min: number; step: number; decimal?: boolean }[] = [
    { key: 'rate', min: 0, step: 1, decimal: true },
    { key: 'driverRate', min: 0, step: 1, decimal: true },
    { key: 'sqftPerGuntha', min: 1, step: 1 },
    { key: 'waterMult', min: 0, step: 0.1, decimal: true },
    { key: 'waterFactor', min: 0, step: 0.001, decimal: true },
    { key: 'pumpExtra', min: 0, step: 1, decimal: true },
    { key: 'repeatDays', min: 1, step: 1 },
  ];

  readonly ratesForm = this.fb.nonNullable.group({
    rate: [DEFAULT_RATES.rate, [Validators.required, Validators.min(0)]],
    driverRate: [DEFAULT_RATES.driverRate, [Validators.required, Validators.min(0)]],
    sqftPerGuntha: [DEFAULT_RATES.sqftPerGuntha, [Validators.required, Validators.min(1)]],
    waterMult: [DEFAULT_RATES.waterMult, [Validators.required, Validators.min(0)]],
    waterFactor: [DEFAULT_RATES.waterFactor, [Validators.required, Validators.min(0)]],
    pumpExtra: [DEFAULT_RATES.pumpExtra, [Validators.required, Validators.min(0)]],
    repeatDays: [DEFAULT_RATES.repeatDays, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  readonly appForm = this.fb.nonNullable.group({
    businessName: ['', [Validators.required, Validators.maxLength(60)]],
    ownerMobile: ['', [Validators.pattern(MOBILE_RE)]],
    upiId: ['', [Validators.pattern(/^$|^[\w.\-]{2,}@[a-zA-Z]{2,}$/)]],
  });

  async ngOnInit(): Promise<void> {
    if (await this.usersSvc.loadAdmin()) void this.loadUsers();
    await this.rates.load();
    this.ratesForm.setValue(this.rates.rates());
    const a = this.rates.app();
    this.appForm.setValue({ businessName: a?.businessName ?? '', ownerMobile: a?.ownerMobile ?? '', upiId: a?.upiId ?? '' });
  }

  async saveRates(): Promise<void> {
    if (this.ratesForm.invalid) {
      this.ratesForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const v = this.ratesForm.getRawValue();
      const r: Rates = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])) as unknown as Rates;
      await this.rates.saveRates(r);
      this.ui.toast('settings.ratesSaved');
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  async saveApp(): Promise<void> {
    if (this.appForm.invalid) {
      this.appForm.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    try {
      const v = this.appForm.getRawValue();
      await this.rates.saveApp({ businessName: v.businessName.trim(), ownerMobile: v.ownerMobile.trim(), upiId: v.upiId.trim() });
      this.ui.saved();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  // ---------- Users (admin only) ----------
  async loadUsers(): Promise<void> {
    this.usersLoading.set(true);
    try {
      this.users.set(await this.usersSvc.list());
    } catch (e) {
      this.ui.error(e, 'load');
    } finally {
      this.usersLoading.set(false);
    }
  }

  async addUser(): Promise<void> {
    if (await this.ui.open(UserForm)) {
      this.ui.toast('users.created');
      await this.loadUsers();
    }
  }

  async toggleAdmin(u: Doc<UserProfile>): Promise<void> {
    if (this.isMe(u) || this.roleOf(u) === 'main') return;
    const give = !u.admin;
    const ok = await this.ui.confirm({
      title: give ? 'users.makeAdminTitle' : 'users.removeAdminTitle',
      message: give ? 'users.makeAdminMsg' : 'users.removeAdminMsg',
      params: { name: u.name },
      ok: give ? 'users.makeAdmin' : 'users.removeAdmin',
      danger: !give,
    });
    if (!ok) return;
    try {
      await this.usersSvc.setAdmin(u.id, give);
      this.ui.saved();
      await this.loadUsers();
    } catch (e) {
      this.ui.error(e);
    }
  }

  isMe(u: Doc<UserProfile>): boolean {
    return u.id === this.auth.user()?.uid;
  }

  async toggleUser(u: Doc<UserProfile>): Promise<void> {
    if (this.isMe(u) || this.roleOf(u) === 'main') return;
    const turnOff = u.active;
    if (turnOff && !(await this.ui.confirm({ title: 'users.disableTitle', message: 'users.disableMsg', params: { name: u.name }, ok: 'users.disable', danger: true }))) return;
    try {
      await this.usersSvc.setActive(u.id, !turnOff);
      this.ui.saved();
      await this.loadUsers();
    } catch (e) {
      this.ui.error(e);
    }
  }

  async backup(): Promise<void> {
    if (!(await this.ui.confirm({ title: 'settings.backup', message: 'settings.backupConfirm', ok: 'settings.backupBtn' }))) return;
    this.backingUp.set(true);
    try {
      const n = await this.exporter.backup();
      this.ui.toast('settings.backupDone', { n });
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.backingUp.set(false);
    }
  }
}
