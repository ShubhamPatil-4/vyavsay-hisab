import { Injectable, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Translation, TranslocoLoader, TranslocoService } from '@jsverse/transloco';
import { DateAdapter } from '@angular/material/core';
import { AuthService } from './auth.service';
import { DbService } from './db.service';
import { Lang } from './models';

const KEY = 'sprayHisab.lang';

@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  private http = inject(HttpClient);
  getTranslation(lang: string) {
    return this.http.get<Translation>(`assets/i18n/${lang}.json`);
  }
}

/** Locale for the date picker: Marathi / English month names, always Western digits (0-9). */
export function dateLocale(l: Lang): string {
  return l === 'mr' ? 'mr-IN-u-nu-latn' : 'en-IN';
}

export function storedLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'en' ? 'en' : 'mr';
  } catch {
    return 'mr';
  }
}

/** Current UI language. Saved in localStorage (login page) and in users/{uid}.lang. */
@Injectable({ providedIn: 'root' })
export class LangService {
  private readonly t = inject(TranslocoService);
  private readonly auth = inject(AuthService);
  private readonly db = inject(DbService);
  private readonly dates = inject(DateAdapter, { optional: true });
  readonly lang = signal<Lang>(storedLang());

  constructor() {
    this.apply(this.lang());
    // Adopt the language stored on the user's profile after login.
    effect(() => {
      const p = this.auth.profile();
      if (p?.lang && p.lang !== this.lang()) this.apply(p.lang);
    });
  }

  private apply(l: Lang): void {
    this.lang.set(l);
    this.t.setActiveLang(l);
    this.dates?.setLocale(dateLocale(l));
    document.documentElement.lang = l;
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* private mode */
    }
  }

  async set(l: Lang): Promise<void> {
    this.apply(l);
    const p = this.auth.profile();
    if (p && p.lang !== l) {
      // Rules allow a user to change only their own `lang` (+ audit fields).
      await this.db.update('users', p.id, { lang: l }).catch(() => undefined);
    }
  }

  toggle(): Promise<void> {
    return this.set(this.lang() === 'mr' ? 'en' : 'mr');
  }
}
