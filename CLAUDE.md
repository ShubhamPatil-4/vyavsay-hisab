# CLAUDE.md — Patil Farm (पाटील फार्म) · spray accounts (फवारणी हिशोब)

## Working rules (from the user)
- **Never run git commands** (no commit, push, add, reset). Only write code; the user does git.
- **Logins = username + password only.** No OTP/SMS, no farmer/driver logins or portals, **no self sign-up** (no setup link on the login page — user's choice). **Admins** = the **main admin** (did the one-time `/setup`, `settings/setup.ownerUid`, can never be changed/switched off) + users with `admin: true` (chosen with the Normal user / Admin radio when adding a user, or Make admin / Remove admin in the list). Only admins create more logins in **Settings → Users** (`UsersService`: second Firebase app so the admin stays signed in) and can switch them off/on; added users have role `owner` (full data access) but cannot manage users, open **Settings** (rates, business, UPI, backup) or **delete farmers / drivers** (admin-only: `isAdmin()` in firestore.rules; `UsersService.isAdmin()` hides Delete items and nav items with `NavItem.admin`; `/owner/settings` has `adminGuard`). Forgotten password (user's choice: self-service): each user may add a **recovery email** (More / profile menu → Recovery email → `verifyBeforeUpdateEmail`; public `logins/{username}` = {uid, email}, get-only). Login = username: tries the recovery email, then `username@sprayhisab.app`. Login page "Forgot password?" → `sendPasswordResetEmail` to that email. No recovery email → admin runs `npm run reset-password` (finds moved users via `logins`).

## Stack
Angular 21 (standalone, zoneless, signals, `@if/@for`, strict) · Angular Material M3 · `@angular/fire` 21 + Firebase 12 (Auth email/password, Firestore with persistent multi-tab cache) · Transloco (`src/assets/i18n/mr.json` default, `en.json`) · SheetJS `xlsx` · jsPDF + autotable (Noto Sans Devanagari embedded from `src/assets/fonts`) · Vitest (Angular unit-test builder) · `@firebase/rules-unit-testing` · Playwright.
Angular 21, not 22: `@angular/fire` does not support 22 yet. No SSR, no PWA, no Cloud Functions/Storage — must stay on the free Spark plan.

## Commands (run in `vyavsay-hisab/vyavsay-hisab`)
- `npm run emulators` — Auth :9099 + Firestore :8080 (+ UI :4000), data in `./emulator-data`. Needs Java 21.
- `npm start` — dev server against the REAL Firebase project (environment.development.ts), real owner login.
- `npm run demo` — **demo mode**: no Firebase/Java; in-memory `DemoStore` (localStorage) with sample data; login `admin` / `admin123`. Switch is `environment.demo` → `DbService`/`AuthService` branch on it.
- `npm run start:emulators` — dev server against the emulators (environment.emulators.ts).
- `npm run start:live` — dev server against the REAL Firebase project (environment.ts, `patil-farm-f7bfa`).
- `npm run deploy:db` — deploy `firestore.rules` + `firestore.indexes.json` only. Collections need no creation (made on first write).
- `npm run build` — production build → `dist/vyavsay-hisab/browser` (prod env → real project).
- `npm test` — unit tests. **On Windows run from an uppercase `D:\` path (PowerShell)**; lowercase `d:` breaks Vitest ("failed to find the runner").
- `npm run test:rules` — rules tests via `firebase emulators:exec`.
- `npm run e2e` — Playwright overflow tests (360 / 1440 px), runs on demo mode.
- `npm run reset-password -- <username> <newPassword>` — Admin SDK script; key in `scripts/service-account.key.json` (git-ignored).

## Structure
```
src/app/core/     models.ts, calc.service.ts(+spec), db.service.ts (Firestore helper: injection context, audit stamps,
                  pagination, aggregation sums, offline-aware writes), auth.service.ts, role.guard.ts, rates.service.ts
                  (settings + open season), people.service.ts (farmers/drivers/plots), spray.service.ts (sprays+payments),
                  balance.service.ts (aggregations), export.service.ts, lang.service.ts, date.util.ts, firebase.config.ts
src/app/shared/   layout-shell (bottom nav / rail / drawer), responsive-table (cards on phone, mat-table otherwise),
                  page-shell, pipes.ts (inr, guntha, sdate, initials), confirm-dialog, ui.service (dialogs/toasts),
                  lang-toggle, farmer-picker, date-range, field-error, screen.service (breakpoints)
src/app/auth/     login, setup (one-time owner creation), change-password
src/app/owner/    dashboard, calculator, calc-result, farmers, farmer-detail (+ledger.ts), farmer-form (PersonForm for
                  farmer/driver), plot-form, spray-form, sprays, payments, payment-form, drivers, driver-detail,
                  reports, seasons, settings, owner.routes.ts
firestore.rules, firestore.indexes.json, firebase.json, .firebaserc, tests/rules/, e2e/, scripts/
```

## Calculation rules (CalcService — keep pure, keep tested)
spacing = rowFt×plantFt; guntha = gunthaDirect>0 ? gunthaDirect : plants×spacing÷sqftPerGuntha (2 dp); acre = guntha÷40;
amount = round(guntha×rate); driverAmount = round(guntha×driverRate); profit = amount−driverAmount;
water = plants×waterMult×waterFactor+pumpExtra (0 plants → 0, 2 dp); nextDue = date+repeatDays.
Required test: 430 plants 4×7 → 11.06 g, ₹498, ₹55, ₹443, 48 L; direct 40 → ₹1800 / ₹200.
**Rate locking:** sprays store rate, driverRate, amounts, water, repeatDays; never recompute saved sprays from settings.

## Data conventions
- Query only via `DbService` builders `where/orderBy/limit` (from `db.service.ts`, NOT `@angular/fire/firestore`) so demo mode keeps working; batches via `db.commit(b => …)`; timestamps via `db.now()`.
- Every write goes through `DbService` (`create/update/merge/batch` + `stampCreate/stampUpdate`) → `createdAt/updatedAt/createdBy/updatedBy/business:'spray'`.
- Dates are local `'YYYY-MM-DD'` strings; display with `sdate` pipe (`21 Nov 26`). Money with `inr` pipe (`₹ 24,390`, en-IN, Western digits).
- Sprays denormalize farmerName, village, plotName, driverName. Sprays/payments carry `seasonId` (open season required to write).
- Balances only via aggregation (`BalanceService`); lists via `DbService.page` (30 rows, cursor). Never load whole collections (except backup).
- Plot `lastSprayDate/nextDue` are recomputed by `SprayService.recomputePlot` after spray save/delete/done.
- New composite queries → add to `firestore.indexes.json`.

## UI conventions
- All visible text via Transloco keys; add every key to **both** `mr.json` and `en.json` (`app.spec.ts` checks parity).
- Mobile-first; breakpoints phone <600, tablet 600–1023, desktop ≥1024 (`ScreenService`). No Bootstrap/Tailwind.
- **Look (user's choice): farm theme everywhere** — cream page `#F6F7F1`, white cards with a light leaf tint (`--card-bg`, `--card-border`, `--card-shadow`), green active nav, amber `--app-harvest` accent, stat cards with round `.stat-icon` badges. Login and inner screens share this palette.
- **Dashboard (user's choice: simple):** greeting + season chip, one **Add farmer** button (full page `/owner/farmers/new` → then Add spray; no Add spray button on Home — it is in the nav), period toggle (today/month/season), 4 KPI cards (billed, received, profit, pending from farmers), due list, recent activity. No chart, no driver cards, no Quick Access list, no custom range.
- **Login page:** follows the theme chosen inside the app (no theme button on the login page — user's choice; dark styles = `:host-context(html.dark-theme)` block at the end of login.scss). Light = LIGHT farm-morning backdrop (cream → soft green, user said the dark one was too dark), white card, green fields + green Log in button, animated SVG slider (`public/login/*.svg`), 3D mouse tilt, namaste farmer peeking over the card (≥1024 px), brand "Patil Farm" (`auth.brand`).
- **Navigation (user's choice, overrides the spec's 240 px drawer):** floating rounded icon-only sidebar with tooltips on tablet AND desktop. **Phones = khata-book style (user's choice): bottom bar = Home + Farmers + More** (`NavItem.only: 'phone'|'wide'`); `/owner` redirects to `/owner/overview` (Home = dashboard, all sizes); the `/owner/more` page lists Sprays, Payments, Drivers, Reports, Calculator, Settings, theme, language, password, logout). The bottom bar is hidden on farmer detail, `spray/*` and `pay/*` (`LayoutShell.hideBottom`) — those pages have their own fixed bottom buttons.
- **Phone khata screens (keep them simple, few options):** farmer list = "You will get" total + search + plain rows (amount on the right) + floating Add farmer; farmer detail = balance card, Bill/WhatsApp/Call, plot chips, entries (date · detail · `Bal.` | you gave | you got), fixed red YOU GAVE / green YOU GOT bar. YOU GAVE → simple spray screen (plot, big amount, date, driver; the rest under "More details"). YOU GOT → full-screen `/owner/pay/new?type=farmer-in&personId=…` (`payment-page`) with the shared `<app-amount-pad>` keypad (`evalExpr`). Tablet/desktop keep the richer layouts and the payment dialog.
- **Theme:** `ThemeService` — always starts LIGHT (ignores OS dark mode); dark only via `html.dark-theme`, toggled from the profile menu / top-bar button, saved in localStorage. Never reintroduce `prefers-color-scheme`.
- **Reuse, don't repeat (user's rule):** every data table = `<app-responsive-table>` (columns via `Col<T>[]`; `footer` for a totals row, `paginate`, `hasMore`/`loadMore`, `rowActions`, `rowClick`). Every KPI / stat card = `<app-kpi>` inside `<app-kpi-grid [cols]>` (shared/kpi.ts; `label` is a Transloco key, `value`/`sub` pre-formatted). Never hand-write `<table>` or `.stat` markup in pages.
- **One component = three files (user's rule):** `name.ts` + `name.html` (`templateUrl`) + `name.scss` (`styleUrl`, when it has styles), side by side in the same folder. No inline `template:` / `styles:`. One component per file (e.g. `KpiGrid` lives in `kpi-grid.ts`, re-exported from `kpi.ts`).
- **Buttons = shared `app-btn` (shared/button.ts):** put it on a native element — `<button app-btn>` (primary), `app-btn="outline"`, `app-btn="text"`, `app-btn="danger"`, `app-btn="success"`; inputs `icon`, `iconEnd`, `size="lg"`, `loading`, `full`; `<a app-btn routerLink>` for links. `.btn-gave`/`.btn-got`/`.big` still map to danger/success/lg. Never use `mat-flat-button` / `mat-stroked-button` / `mat-button` for text buttons; only round icon-only buttons stay `mat-icon-button`.
- **Form spacing:** `subscriptSizing: 'dynamic'` is global, so stacked fields need row gaps (global `.form-grid` uses `gap: 24px 14px`); never let a hint touch the next field's floating label.
- **Branding:** name "Patil Farm" / "पाटील फार्म" (`app.name`, `auth.brand`, `<title>` in index.html); favicon = green tile + white tractor + sun (`public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, theme-color `#2e7d32`).
- Reports page has **no chart** (user's choice) — tables + KPI cards only. The dashboard has no chart either.
- `ResponsiveTable` row buttons input is `rowActions` — never name an input `actions` (it would match `PageShell`'s `[actions]` content slot).
- Colours: primary farm green `#2E7D32` (strong `#1B5E20`, soft `#E8F5E9`; Material palette `green`, tertiary `orange`), gave/due red `#B3122A` (`.gave`, `.btn-gave`), got/paid green `#0B7A44` (`.got`, `.btn-got`).
- Touch targets ≥ 44 px, base font 16 px, no fixed heights on text, no horizontal scroll at 360 px.
- Confirm before delete (`UiService.confirmDelete`), toast after save (`UiService.saved`).
