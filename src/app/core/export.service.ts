import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Timestamp } from '@angular/fire/firestore';
import { DbService, ColName } from './db.service';

export interface Sheet {
  name: string;
  rows: Record<string, unknown>[];
}

const FONT_URL = 'assets/fonts/NotoSansDevanagari-Regular.ttf';

/** Excel (SheetJS), PDF (jsPDF + autotable, Noto Sans Devanagari embedded) and JSON downloads. Libraries load lazily. */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private http = inject(HttpClient);
  private db = inject(DbService);
  private fontB64: string | null = null;

  async xlsx(sheets: Sheet[], filename: string): Promise<void> {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    for (const s of sheets) {
      const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{}]);
      XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
    }
    XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : filename + '.xlsx');
  }

  private async font(): Promise<string> {
    if (this.fontB64) return this.fontB64;
    const buf = await firstValueFrom(this.http.get(FONT_URL, { responseType: 'arraybuffer' }));
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    this.fontB64 = btoa(bin);
    return this.fontB64;
  }

  /**
   * PDF table. Note: jsPDF has no complex-script shaping, so some Marathi conjuncts / vowel signs
   * may print slightly out of place. Use the browser "Print → Save as PDF" button for perfect Marathi.
   */
  async pdf(title: string, subtitle: string, head: string[], body: (string | number)[][], filename: string, foot?: (string | number)[]): Promise<void> {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({ orientation: head.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    let font = 'helvetica';
    try {
      doc.addFileToVFS('NotoSansDevanagari.ttf', await this.font());
      doc.addFont('NotoSansDevanagari.ttf', 'NotoDeva', 'normal');
      doc.addFont('NotoSansDevanagari.ttf', 'NotoDeva', 'bold');
      font = 'NotoDeva';
    } catch (e) {
      console.warn('PDF font not loaded, using Helvetica', e);
    }
    doc.setFont(font, 'normal');
    doc.setFontSize(15);
    doc.text(title, 40, 40);
    doc.setFontSize(10);
    doc.text(subtitle, 40, 58);
    autoTable(doc, {
      startY: 72,
      head: [head],
      body: body.map((r) => r.map(String)),
      foot: foot ? [foot.map(String)] : undefined,
      styles: { font, fontSize: 9 },
      headStyles: { font, fillColor: [11, 79, 179] },
      footStyles: { font, fillColor: [226, 244, 234], textColor: [11, 122, 68] },
    });
    doc.save(filename.endsWith('.pdf') ? filename : filename + '.pdf');
  }

  downloadText(text: string, filename: string, type = 'application/json'): void {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /**
   * Full backup: every collection → one Excel file (one sheet each) + one JSON file.
   * Reads every document once (counts against the 50k/day free read quota).
   */
  async backup(): Promise<number> {
    const cols: ColName[] = ['farmers', 'plots', 'drivers', 'sprays', 'payments', 'seasons', 'settings', 'users'];
    const data: Record<string, Record<string, unknown>[]> = {};
    let total = 0;
    for (const c of cols) {
      const rows = await this.db.list<Record<string, unknown>>(this.db.q(c));
      data[c] = rows.map((r) => flatten(r));
      total += rows.length;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    await this.xlsx(
      cols.map((c) => ({ name: c, rows: data[c] })),
      `spray-hisab-backup-${stamp}.xlsx`,
    );
    this.downloadText(JSON.stringify({ exportedAt: new Date().toISOString(), collections: data }, null, 2), `spray-hisab-backup-${stamp}.json`);
    return total;
  }
}

/** Timestamps → ISO strings so Excel/JSON are readable. */
function flatten(r: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) {
    if (v instanceof Timestamp) out[k] = v.toDate().toISOString();
    else if (v && typeof v === 'object' && typeof (v as Timestamp).toDate === 'function') out[k] = (v as Timestamp).toDate().toISOString();
    else out[k] = v;
  }
  return out;
}
