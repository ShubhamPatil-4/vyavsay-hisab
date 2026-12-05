import QRCode from 'qrcode';

export interface UpiPay {
  /** Payee UPI id (Settings → UPI id), e.g. patilfarm@okaxis */
  upiId: string;
  /** Payee name shown in the UPI app. */
  payee: string;
  /** Amount in rupees (0 = let the payer type it). */
  amount: number;
  /** Short note shown in the UPI app. */
  note?: string;
}

/** Standard UPI deep link — GPay / PhonePe / Paytm / BHIM all read it (also from a QR code). */
export function upiLink(p: UpiPay): string {
  const q = new URLSearchParams({ pa: p.upiId.trim(), pn: p.payee.trim() || p.upiId.trim(), cu: 'INR' });
  if (p.amount > 0) q.set('am', p.amount.toFixed(2));
  if (p.note) q.set('tn', p.note.slice(0, 50));
  return `upi://pay?${q.toString()}`;
}

export interface QrCardText {
  title: string;
  name: string;
  amount: string;
  upiId: string;
  footer: string;
}

/** A shareable PNG card: business name, farmer, amount, the QR code and the UPI id. Drawn on a canvas (no server). */
export async function qrCardPng(link: string, t: QrCardText): Promise<Blob> {
  const W = 720;
  const H = 1000;
  const QR = 520;
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, link, { width: QR, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1b5e20', light: '#ffffff' } });

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const font = (size: number, weight = 600) => `${weight} ${size}px "Noto Sans Devanagari", "Noto Sans", system-ui, sans-serif`;
  const center = (text: string, y: number, size: number, color: string, weight = 600) => {
    g.font = font(size, weight);
    g.fillStyle = color;
    g.textAlign = 'center';
    let s = text;
    while (g.measureText(s).width > W - 60 && s.length > 4) s = s.slice(0, -2);
    g.fillText(s === text ? s : s + '…', W / 2, y);
  };

  g.fillStyle = '#f6f7f1';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#2e7d32';
  g.fillRect(0, 0, W, 110);
  center(t.title, 70, 40, '#ffffff', 700);
  center(t.name, 170, 34, '#1d2a1e', 600);
  center(t.amount, 235, 56, '#b3122a', 800);
  // white rounded tile behind the QR
  const x = (W - QR - 40) / 2;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(x, 270, QR + 40, QR + 40, 28);
  g.fill();
  g.drawImage(qr, x + 20, 290, QR, QR);
  center(t.upiId, 880, 30, '#1d2a1e', 600);
  center(t.footer, 935, 26, '#66705f', 500);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('qr'))), 'image/png'));
}
