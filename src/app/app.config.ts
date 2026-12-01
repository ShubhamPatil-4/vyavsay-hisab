import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MAT_SNACK_BAR_DEFAULT_OPTIONS } from '@angular/material/snack-bar';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { IN_DATE_FORMATS, InDateAdapter } from './shared/in-date-adapter';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { provideFirebase } from './core/firebase.config';
import { dateLocale, storedLang, TranslocoHttpLoader } from './core/lang.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    provideHttpClient(),
    ...provideFirebase(),
    provideTransloco({
      config: {
        availableLangs: ['mr', 'en'],
        defaultLang: 'mr',
        fallbackLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { logMissingKey: isDevMode() },
      },
      loader: TranslocoHttpLoader,
    }),
    // Load the saved language before first render so nothing flashes untranslated.
    provideAppInitializer(() => {
      const t = inject(TranslocoService);
      const lang = storedLang();
      t.setActiveLang(lang);
      return firstValueFrom(t.load(lang)).then(() => undefined);
    }),
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } },
    { provide: MAT_SNACK_BAR_DEFAULT_OPTIONS, useValue: { duration: 3000 } },
    // Date picker: native adapter; Marathi/English month names with Western digits (switched by LangService).
    { provide: DateAdapter, useClass: InDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: IN_DATE_FORMATS },
    { provide: MAT_DATE_LOCALE, useFactory: () => dateLocale(storedLang()) },
  ],
};
