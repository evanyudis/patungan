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

1. `Siapa aja?` — explicit participants, payer selection, and removal with undo.
2. `Pesan apa aja?` — menu names, unit prices, quantities, and shared assignee chips. `Bagi rata` remains available for old bills.
3. `Pajak & service` — both off initially; enabling uses 10% tax/PB1 and 5% service. Each fee can be included in menu prices or added on top.
4. `Cetak struk` — a thermal receipt feeds out of a stationary slot. Tap or use `Lewati cetak` to finish immediately, then scroll the full-length document. A compact group summary leads to expandable per-person items and totals. Editing and printing again uses a short reprint.

New bills use a `v3.` prefix and UTF-8 base64url JSON in `s`, reducing the URL length for QR sharing. The decoder still accepts legacy percent-encoded JSON. Split mode (`even` or `perItem`) are part of that same state and are also stored in `localStorage` as `patungan:last-state`, so the last bill comes back if the URL has no state. The current flow position is stored separately as `step=0..3`; old links that only contain `?s=` still decode, and complete old bills open on the receipt.

## Craft

`/craft` shows four live demos from `components/craft/*.tsx`, each with its date, note, and Copy code button. A prebuild script reads the real files into `lib/generated/craft-source.ts`; copied TSX includes the current component and companion CSS. Shared `@/components/ui/*` imports require shadcn/ui in the host; no bill-state imports are included. The printer replaces the old tear-off and paid interactions. Old craft slugs redirect to their replacements. I used plain TSX instead of MDX to keep the project small and avoid a content pipeline for four short entries.

## Fonts

Inter is loaded through `next/font/google` and served locally in the build. App amounts use tabular numerals; receipt amounts use fixed monospace cells. Surfaces are white with neutral portfolio-style fills and one blue accent.

## Offline

Production builds register `public/sw.js`. Installation caches all craft pages plus their scripts, styles, and fonts; shared URL navigations reuse the cached page shell while retaining the bill in `?s=`. Offline use is ready after the worker finishes installing. Dev mode does not register it.

## Verification

`npm test` covers shared quantities, included/added fees, payer rounding, Unicode URL state, legacy links, undo, copied source, and offline shell installation. `npm run build` checks TypeScript and all routes. Browser checks cover printing, scrolling through the slot, edit/reprint, shared links, and mobile layouts. Keyboard positioning, safe areas, vibration, QR camera scanning, and frame rate still need real-device testing.

Share links open a read-only receipt. They do not edit the bill or write into the viewer's saved bills. The creator keeps editing from Tagihan berlangsung on their own phone.


## Receipt details

An optional event name, print timestamp, and receipt number travel with the shared state. Quantity multiplies the unit price; assigned people split that item evenly. Tax and service use the same pre-fee menu base. When fees are included, that base is extracted from the menu price and those fees are itemized without being added twice.

Each final person total is rounded down, and the payer receives the remainder so the person totals reconcile to the rounded grand total. Transfer destinations travel with the bill and can be copied from the shared receipt. PNG export is omitted.

## Receipt typography (v4)

App chrome uses Inter 400/600. New bills start with no participants; the first person added is the payer, and item assignment is always explicit. Receipt paper uses **DotGothic16**, loaded and self-hosted by `next/font/google` under the SIL Open Font License. Its compact raster-shaped Latin glyphs resemble Indonesian POS output more closely than VT323's terminal letters, Courier Prime's typewriter serifs, or the smoother Space Mono and IBM Plex Mono. No blur or image font is used.

Compare the same receipt in all five candidates at `/lab/receipt-font`. All use at least 16px amounts and 20px totals, the same columns, and the same bill. To switch the app and craft default, change the font import and loader in `lib/receipt-font.ts`, keeping `variable: "--font-receipt"`, `preload: true`, `display: "block"`, and `adjustFontFallback: false`. The persistent root shell preloads the font. The app waits up to 1.5 seconds for DotGothic16. A blocked font still renders the receipt in Courier New with a retry note, including on shared links. Font rules apply only to `.thermal-paper`. The other four candidates belong only to the lab route. Copyable printer code accepts the host's `--font-receipt` variable and falls back to Courier New; supply your own licensed monospace font when embedding it.

The print feed uses WAAPI transforms, up to 18 quantized feed-and-hold steps, and a 2.2-second timeline. Tap, wheel, touch movement, scroll keys, or the CTA finishes it immediately; programmatic scroll and focus do not. Reduced motion uses a 200ms fade. The edge uses repeating 8px SVG mask segments; no paper texture or blurred ink is added. Receipt emphasis uses size and uppercase, with font synthesis disabled.


## Step continuity (v5)

The header and CTA remain mounted. Step bodies use direction-aware 24px spring transitions (350ms enter, 250ms exit), focus the new heading, and make exiting content inert. The first item uses a decorative 30ms opacity stagger for up to six chips, with no cross-step layout identities. Selected chips move only within their own group. The running total crossfades into the receipt instead of travelling, because the full-paper reveal masks the destination. The printer slot and paper begin at the CTA's measured top edge while the CTA stays available for sharing. Reduced motion uses only fades and static numeric values.

The app and craft printer use a full-height clipped paper window with native document scrolling. The existing `contained` and `document` props remain supported. Radix accordion sections are collapsed initially, support an expand-all control, and open temporarily for browser printing. Rounding still reconciles to the payer, with no rounding rows on the receipt.

`npm run lint` uses the existing TypeScript compiler to check types and unused imports/parameters; no lint dependency is added. `npm test` also covers empty participants, legacy links, unassigned items, rounding combinations, receipt structure, and accessible totals.

## Primitives and printer (v6)

Controls use the CLI-installed shadcn/ui Radix primitives in `components/ui`. One neutral OKLCH token set supplies the UI; Inter remains the app font and DotGothic16 stays on the paper. Removal recovery remains an inline Card status with Undo. Price edits preserve the caret's digit position, percentage fields have visible borders and suffixes, and Back restores each step's scroll.

The paper translates downward through the slot's clipped window. Rows develop from pale to ink, the head shivers during holds, a subtle lean settles into a sway, and optional vibration follows the compositor clock. Reduced motion uses a 200ms fade with full ink and no vibration. The CTA remains enabled while printing and fast-forwards the feed.

`npm run lint` also runs `node scripts/check-css-dupes.mjs`; GitHub Checks runs tests, lint, and build. Review media, reproducible browser scripts, references, and real-device limitations are in [the v6 verification report](docs/reviews/v6/verification.md).
