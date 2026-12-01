import { Injectable, inject } from '@angular/core';
import { ComponentType } from '@angular/cdk/portal';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ConfirmData, ConfirmDialog } from './confirm-dialog';
import { ScreenService } from './screen.service';
import { WriteResult } from '../core/db.service';

/** Dialogs (full screen on phones, ≤560 px modal elsewhere), confirms and toasts. */
@Injectable({ providedIn: 'root' })
export class UiService {
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private screen = inject(ScreenService);
  private t = inject(TranslocoService);

  open<C, D = unknown, R = unknown>(cmp: ComponentType<C>, data?: D, cfg: MatDialogConfig<D> = {}): Promise<R | undefined> {
    const phone = this.screen.isPhone();
    const ref = this.dialog.open<C, D, R>(cmp, {
      data,
      autoFocus: 'first-tabbable',
      ...(phone
        ? { width: '100vw', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh', panelClass: 'full-screen-dialog' }
        : { width: '560px', maxWidth: 'calc(100vw - 32px)' }),
      ...cfg,
    });
    return firstValueFrom(ref.afterClosed());
  }

  async confirm(data: ConfirmData): Promise<boolean> {
    const ref = this.dialog.open<ConfirmDialog, ConfirmData, boolean>(ConfirmDialog, {
      data,
      width: '400px',
      maxWidth: 'calc(100vw - 32px)',
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }

  confirmDelete(what: string): Promise<boolean> {
    return this.confirm({ title: 'common.deleteTitle', message: 'common.deleteMsg', params: { what }, ok: 'common.delete', danger: true });
  }

  toast(key: string, params?: Record<string, unknown>): void {
    this.snack.open(this.t.translate(key, params), this.t.translate('common.ok'));
  }

  saved(r: WriteResult = 'saved'): void {
    this.toast(r === 'queued' ? 'common.savedOffline' : 'common.saved');
  }

  /** Shows a toast for a failed Firestore call. `kind` picks the fallback text: a failed save or a failed load. */
  error(e?: unknown, kind: 'save' | 'load' = 'save'): void {
    console.error(e);
    const code = (e as { code?: string })?.code ?? '';
    if (/permission/.test(code)) this.toast('common.errPermission');
    else if (/failed-precondition/.test(code)) this.toast('common.errIndex');
    else if (/unavailable|network/.test(code)) this.toast('common.errNetwork');
    else this.toast(kind === 'load' ? 'common.errLoad' : 'common.errGeneric');
  }
}
