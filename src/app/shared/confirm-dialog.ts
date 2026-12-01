import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppButton } from './button';

export interface ConfirmData {
  title: string;
  message?: string;
  params?: Record<string, unknown>;
  ok?: string;
  danger?: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [AppButton, MatDialogModule, TranslocoPipe],
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
}
