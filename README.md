# Private Party Time

Booking app for a mobile cocktail bar and bartending business. Customers pick a bar from the menu, get a live estimate and send a booking request. The bar runs its bookings from a PIN-locked office on its own phone or tablet.

© 2026 CyberCorvus Limited. All rights reserved. Created by Mihai-Andrei Bodogan-Axinte.

## What it does

**For customers (no account needed)**
- The bar menu: Prosecco reception, The house bar, Cocktail bar, Cocktail masterclass.
- Booking form with event type, date, start time, hours, guests, venue, indoor/outdoor, extras and contact details. The estimate and deposit update as they type.
- A booking card with a QR code. The QR code and the link inside it carry the whole request, so the bar can add it with one scan or tap.
- Send by WhatsApp or email, save the QR image, or share.

**For the bar (Settings > "This device belongs to the bar", then a 4-digit PIN)**
- Office with upcoming bookings, requests waiting for a reply, confirmed this month and booked value.
- Scan QR: camera or photo scanning of a customer's booking card, or look up by reference.
- Booking detail: status, deposit paid, agreed price, contact buttons, private bar notes.
- Guest menu QR: pick the drinks for a party and print a QR code for the bar counter. Guests see a menu page in English or Romanian.
- Booking QR poster: a printable QR that opens the booking page, for the van, stand or flyers.
- Prices and business details, encrypted backup and restore (PBKDF2 + AES-GCM), CSV export.

**Everywhere:** English and Romanian, light/dark/automatic theme, searchable user manual, first-run introduction, About screen, privacy policy, "Delete all my data". Data stays on the device.

## How QR codes work without a server

Booking data is compressed (deflate) and base64url-encoded into the link `…/#/import/<data>`. The QR code holds that link. When the bar opens or scans it, the app validates every field before saving. Guest menus work the same way with `…/#/menu/<data>`. Because the data lives in the link, the booking page can be a static site (GitHub Pages).

## Before you publish

Edit `src/config.js`:
- `BUSINESS`: business name, bookings email, phone, WhatsApp number, booking page address, currency, deposit percentage.
- `PACKAGES` and `ADDONS`: default prices. The bar can override them on its own device in Settings > Prices, but customers' phones use the values in `config.js`.

## Build

```bash
npm ci
npm run dev       # local development
npm run build     # single self-contained dist/index.html
npm run preview   # serve the build
```

## Release

**Booking page (web):** pushing to `main` runs `.github/workflows/pages.yml` and publishes to GitHub Pages. Turn Pages on once in the repo: Settings > Pages > Source: GitHub Actions. The default address is `https://gruntoneer-maba.github.io/PrivatePartyTime/`.

**Android app:** the project is ready for Capacitor (`capacitor.config.json`, `webDir: dist`).

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npm run build && npx cap sync android
```

Add the camera permission (`android.permission.CAMERA`) to `AndroidManifest.xml` for the scanner. File downloads (QR images, backups, CSV) need the Capacitor Filesystem and Share plugins inside the Android app; in the browser they work as normal downloads. Sign releases as described in the capacitor-android-build process.

## Project layout

- `src/main.js`: screens and routing
- `src/config.js`: business details, packages, prices, cocktails
- `src/i18n/`: English and Romanian text
- `src/codec.js`: packing and validating booking/menu links
- `src/qr.js`, `src/scanner.js`: QR creation and scanning
- `src/secure.js`: PIN hashing and encrypted backups
- `src/store.js`: local storage and price calculation
- `src/styles.css`: design (bottle green, brass, porcelain; Bodoni Moda and Manrope)

## Security

CodeQL runs on every push, pull request and weekly. Data from links and QR codes is treated as untrusted: fields are type-checked and length-limited, and everything is HTML-escaped when shown. CSV export guards against spreadsheet formula injection.

## Licence

Proprietary. See `LICENSE` and `THIRD_PARTY_NOTICES`.

## Android APK

`.github/workflows/android.yml` builds an APK on every push to `main` or `booking-app` and attaches it to the workflow run (Actions > Android APK > Artifacts). Each build's `versionCode` is the run number, so newer builds install over older ones.

To make updates install without uninstalling, create one release keystore and add it as repository secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Keep a copy of the keystore and passwords outside GitHub: without them you can never ship an update to installed apps. Until the secrets exist, APKs are debug-signed and each new build needs the old one uninstalled first.
