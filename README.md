# Patungan

Tiny split-bill app for a portfolio playground. No backend, no login, no analytics.

## Run

```bash
npm install
npm run dev
```

Custom port:

```bash
npm run dev -- -p 3100
```

`npm run dev` (webpack) works on macOS outside the Codex sandbox; inside the sandbox it can hit `EMFILE`, where `npm run build && npm start` works.

Build:

```bash
npm run build
```

## State format

The app is a four-step phone flow:

1. `Siapa aja?` — name chips, payer, swipe/delete with undo.
2. `Pesan apa aja?` — menu names, unit prices, quantities, and shared assignee chips. `Bagi rata` remains available for old bills.
3. `Pajak & service` — both off initially; enabling uses 10% tax/PB1 and 5% service. Each fee can be included in menu prices or added on top.
4. `Cetak struk` — a thermal receipt feeds out of a stationary slot. Tap or use `Lewati cetak` to finish immediately, then scroll the paper. Each person keeps their ordered items, totals, and reversible Lunas stamp. Editing and printing again uses a short reprint.

New bills use a `v3.` prefix and UTF-8 base64url JSON in `s`, reducing the URL length for QR sharing. The decoder still accepts legacy percent-encoded JSON. Split mode (`even` or `perItem`) and paid status are part of that same state and are also stored in `localStorage` as `patungan:last-state`, so the last bill comes back if the URL has no state. The current flow position is stored separately as `step=0..3`; old links that only contain `?s=` still decode, and complete old bills open on the receipt.

## Craft

`/craft` shows five live demos from `components/craft/*.tsx`, each with its date, note, and Copy code button. A prebuild script reads the real files into `lib/generated/craft-source.ts`; copied TSX includes component dependencies and the companion Tailwind CSS, with no app imports. The printer and Lunas stamp replace the tear-off row and paid button. Old craft slugs redirect to their replacements. I used plain TSX instead of MDX to keep the project small and avoid a content pipeline for five short entries.

## Fonts

Inter is loaded through `next/font/google` and served locally in the build. Amounts use tabular numerals. Surfaces are white with neutral portfolio-style fills and one blue accent.

## Offline

Production builds register `public/sw.js`. Installation caches all craft pages plus their scripts, styles, and fonts; shared URL navigations reuse the cached page shell while retaining the bill in `?s=`. Offline use is ready after the worker finishes installing. Dev mode does not register it.

## Verification

`npm test` covers shared quantities, included/added fees, payer rounding, Unicode URL state, legacy links, undo, copied source, and offline shell installation. `npm run build` checks TypeScript and all routes. Browser checks cover printing, scrolling through the slot, edit/reprint, Lunas undo, shared links, and mobile layouts. Keyboard positioning, safe areas, vibration, QR camera scanning, and frame rate still need real-device testing.

Share links are snapshots: paid changes on another phone stay on that phone until it shares an updated link.


## Receipt details

An optional event name, print timestamp, and receipt number travel with the shared state. Quantity multiplies the unit price; assigned people split that item evenly. Tax and service use the same pre-fee menu base. When fees are included, that base is extracted from the menu price and those fees are itemized without being added twice.

Each final person total is rounded down, and the payer receives the remainder so the person totals reconcile to the rounded grand total. QR codes are generated locally with `qrcode.react`; very large bills fall back to the share link. No external QR service receives bill data. PNG export is omitted.
