# फवारणी हिशोब · Spray Hisab

Responsive website for a tractor-spray business: calculates guntha, farmer charge, driver pay, profit and spray water, and keeps a khata-style ledger per farmer and per driver. Marathi (default) and English.

- **One login only — the owner (admin)**, with **username + password**. No OTP / SMS. Farmers and drivers are records the owner manages.
- Angular 21 · Angular Material (M3) · @angular/fire + Firebase Auth & Firestore · Transloco · SheetJS · jsPDF
- Runs on the **free Firebase Spark plan** (no Cloud Functions, no Storage, no billing).

---

## 0. Quick look – demo mode (no Firebase, no Java)

```bash
npm install
npm start
```
Open http://localhost:4200 and log in with **username `admin`**, **password `admin123`**.
`npm start` runs **demo mode**: sample Marathi data lives only in this browser (Settings → *Reset demo data* restores it).
Demo mode is never used by the production build (`npm run build`).

## 1. Requirements (one-time, on your computer)

| Tool | Why | Install |
|---|---|---|
| Node.js 20+ (you have 24) | build / run | https://nodejs.org |
| **Java 21** | Firebase emulators (local database) | `winget install EclipseAdoptium.Temurin.21.JRE` then **open a new terminal** and check `java -version` |
| Google Chrome | Playwright tests | already installed |

Then, in this folder:

```bash
npm install
```

## 2. Run locally (no real Firebase needed)

With the real local database (needs Java 21). Two terminals, both in `vyavsay-hisab/vyavsay-hisab`:

```bash
# Terminal 1 – local Auth + Firestore (data kept in ./emulator-data)
npm run emulators

# Terminal 2 – the website, connected to the emulators
npm run start:emulators
```

Open http://localhost:4200 → click **पहिली सेटअप / First-time setup** → create the owner (business name, your name, username, password). You are logged in as the owner. The setup page locks itself after the first owner is created.

Emulator UI (see the local data): http://127.0.0.1:4000

> `npm start` = demo (no database). `npm run start:emulators` = local Firebase emulators. `npm run build` (production) = your **real Firebase project**.

## 3. Tests

```bash
npm test             # unit tests (CalcService, ledger, i18n key parity)
npm run test:rules   # Firestore security rules on the emulator (needs Java)
npm run e2e          # Playwright: no horizontal scroll at 360 px and 1440 px (uses demo mode)
```

> **Windows note:** run `npm test` from PowerShell / a terminal whose path starts with capital `D:\…`. Vitest fails with "failed to find the runner" if the drive letter is lowercase (`d:\…`, e.g. from Git Bash).

## 4. Create the real Firebase project (free)

1. https://console.firebase.google.com → **Add project** (e.g. `spray-hisab`). Google Analytics: off. Stay on the **Spark (free)** plan — never upgrade.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable** (leave "Email link" off).
3. **Build → Firestore Database → Create database** → production mode → region `asia-south1 (Mumbai)`.
4. **Project settings (⚙) → General → Your apps → Web (`</>`)** → register app "spray-hisab-web" (do **not** tick Firebase Hosting setup there). Copy the `firebaseConfig` values into **`src/environments/environment.ts`**:

   | paste this | into |
   |---|---|
   | `apiKey` | `apiKey` |
   | `authDomain` | `authDomain` |
   | `projectId` | `projectId` |
   | `appId` | `appId` |
   | `messagingSenderId` | `messagingSenderId` |

   These web-config values are not secrets; data is protected by `firestore.rules`.
5. Put the same project id in **`.firebaserc`** (replace `PASTE_PROJECT_ID`).

## 5. Deploy (Firebase Hosting, free `*.web.app` address)

```bash
npm i -g firebase-tools        # once
firebase login                 # once
npm run build                  # → dist/vyavsay-hisab/browser
firebase deploy --only firestore:rules,firestore:indexes,hosting
```

(`firebase.json` is already set up: Hosting public dir `dist/vyavsay-hisab/browser`, SPA rewrite to `/index.html`, Firestore rules + indexes. You do not need to run `firebase init`.)

Your site: `https://<project-id>.web.app`. Open it → **First-time setup** → create the owner.

Indexes take a few minutes to build after the first deploy; if a list shows an error in the meantime, wait and reload.

## 6. Forgot the password?

The browser cannot reset a password without email/SMS, so use the small local script (Firebase Admin SDK, runs on your computer, free plan):

1. Firebase console → ⚙ Project settings → **Service accounts** → **Generate new private key**.
2. Save the file as `scripts/service-account.key.json` (**git-ignored — never commit or share it**).
3. Run:
   ```bash
   npm run reset-password -- <username> <newPassword>
   ```

Against the local emulator: `set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` (PowerShell: `$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"`) then the same command — no key needed.

## 7. Daily use (owner)

| Task | Taps from Home |
|---|---|
| Add spray | 1 (red **फवारणी जोडा** button or bottom-bar **+**) |
| Add payment received | 1 (green **मिळाले ₹**) → pick farmer |
| See dues / overdue | 0 (on Home) |
| Mark planned spray done | 1 (**पूर्ण** on the due list) |

Farmer page: balance cards, Plots / Ledger / Payments, red **दिले ₹** and green **मिळाले ₹** buttons, **Copy WhatsApp bill**.

## 8. Calculation rules

```
spacing      = rowFt × plantFt
areaSqft     = plants × spacing
guntha       = gunthaDirect > 0 ? gunthaDirect : areaSqft ÷ sqftPerGuntha   (2 decimals)
acre         = guntha ÷ 40
amount       = round(guntha × rate)            driverAmount = round(guntha × driverRate)
profit       = amount − driverAmount
water        = plants × waterMult × waterFactor + pumpExtra   (0 plants → 0)
nextDue      = sprayDate + repeatDays (6 or 7)
```
Defaults: rate 45, driverRate 5, sqftPerGuntha 1089, waterMult 4, waterFactor 0.025, pumpExtra 5, repeatDays 7 (editable in Settings).
Every spray stores the rates it used — changing Settings never changes old sprays.

## 9. Free-plan limits (50,000 reads / day)

Totals use Firestore **aggregation queries** (≈1 read per 1,000 records), lists are paginated (30 rows), filtered by date, and cached offline. The **Backup** button reads every record once — use it occasionally, not daily.

## 10. Manual responsive check

Chrome DevTools → device toolbar, check each width: **360, 414, 768, 1024, 1440 px**, light and dark mode (DevTools → Rendering → `prefers-color-scheme`).

- [ ] No horizontal scroll on any page
- [ ] Phone (< 600): bottom bar (Home, Farmers, Add Spray, Payments, More); dialogs full-screen; tables as cards; red/green buttons fixed at bottom of farmer page
- [ ] Tablet (600–1023): left rail; dialogs centred ≤ 560 px; tables
- [ ] Desktop (≥ 1024): side drawer always open; farmer page shows plots and ledger side by side
- [ ] Long Marathi labels not cut off; buttons ≥ 44 px

## 11. Security model

`firestore.rules`: only a signed-in user whose `users/{uid}` has `role == 'owner'` and `active == true` can read/write. Everyone else (signed out, or anyone who creates an account with the public API key) gets nothing except the public `settings/setup` flag. Sprays and payments of a **closed season** cannot be created, changed or deleted; closed seasons cannot be reopened. The `/setup` page and rule only work while `settings/setup` does not exist.
