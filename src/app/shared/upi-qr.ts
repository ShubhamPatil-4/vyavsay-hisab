import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppButton } from './button';
import { formatInr } from './pipes';
import { UiService } from './ui.service';
import { qrCardPng, upiLink } from './upi';

export interface UpiQrData {
  upiId: string;
  payee: string;
  farmerName: string;
  /** Farmer's 10-digit mobile (WhatsApp chat), optional. */
  mobile?: string;
  amount: number;
  /** Message sent with the QR (e.g. the Marathi bill). */
  text: string;
}

/**
 * UPI payment QR for a farmer's pending amount (free — no payment gateway).
 * Phone: "Share on WhatsApp" sends the QR picture + bill text through the phone's share menu.
 * Where sharing pictures is not possible (most desktops) the QR is downloaded and WhatsApp opens with the text.
 */
@Component({
  selector: 'app-upi-qr',
  imports: [AppButton, MatDialogModule, MatButtonModule, MatIconModule, MatProgressBarModule, TranslocoPipe],
  templateUrl: './upi-qr.html',
  styleUrl: './upi-qr.scss',
})
export class UpiQr implements OnInit, OnDestroy {
  readonly data = inject<UpiQrData>(MAT_DIALOG_DATA);
  private t = inject(TranslocoService);
  private ui = inject(UiService);
  readonly img = signal<string | null>(null);
  readonly busy = signal(false);
  readonly amountText = formatInr(this.data.amount);
  private png: Blob | null = null;

  async ngOnInit(): Promise<void> {
    try {
      const link = upiLink({ upiId: this.data.upiId, payee: this.data.payee, amount: this.data.amount, note: this.data.farmerName });
      this.png = await qrCardPng(link, {
        title: this.data.payee,
        name: this.data.farmerName,
        amount: this.amountText,
        upiId: 'UPI: ' + this.data.upiId,
        footer: this.t.translate('upi.scan'),
      });
      this.img.set(URL.createObjectURL(this.png));
    } catch (e) {
      this.ui.error(e);
    }
  }

  ngOnDestroy(): void {
    const u = this.img();
    if (u) URL.revokeObjectURL(u);
  }

  private file(): File | null {
    return this.png ? new File([this.png], `upi-${this.data.farmerName.replace(/\s+/g, '-')}.png`, { type: 'image/png' }) : null;
  }

  async share(): Promise<void> {
    const f = this.file();
    if (!f) return;
    this.busy.set(true);
    try {
      if (navigator.canShare?.({ files: [f] })) {
        // Phone share sheet → pick WhatsApp → pick the farmer's chat.
        await navigator.share({ files: [f], text: this.data.text });
      } else {
        // No picture sharing here: save the QR, open WhatsApp with the text, attach the saved picture there.
        this.download();
        const m = this.data.mobile ? '91' + this.data.mobile : '';
        window.open(`https://wa.me/${m}?text=${encodeURIComponent(this.data.text)}`, '_blank', 'noopener');
        this.ui.toast('upi.attachHint');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }

  download(): void {
    const u = this.img();
    if (!u) return;
    const a = document.createElement('a');
    a.href = u;
    a.download = this.file()!.name;
    a.click();
  }
}
