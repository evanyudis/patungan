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

1. `Siapa aja?` — names, payer, swipe/delete with undo.
2. `Pesan apa aja?` — `Bagi rata` total by default, or `Per item` with assignee chips.
3. `Pajak & service` — both off initially; enabling uses 11% tax and 10% service, editable to match the bill.
4. `Struk` — per-person totals, `Lunas` tear-off rows, rounding note, share link.

The whole bill is encoded in the `s` query parameter as `encodeURIComponent(JSON.stringify(state))`. Split mode (`even` or `perItem`) and paid status are part of that same state and are also stored in `localStorage` as `patungan:last-state`, so the last bill comes back if the URL has no state. The current flow position is stored separately as `step=0..3`; old links that only contain `?s=` still decode, and complete old bills open on the receipt.

## Craft

`/craft` shows five live demos from `components/craft/*.tsx`, each with its date, note, and Copy code button. A prebuild script reads the real files into `lib/generated/craft-source.ts`; copied TSX includes component dependencies and the companion Tailwind CSS, with no app imports. The old `/craft/tear-receipt` slug redirects to `/craft/lunas-tear-row`. I used plain TSX instead of MDX to keep the project small and avoid a content pipeline for five short entries.

## Fonts

Inter is loaded through `next/font/google` and served locally in the build. Amounts use tabular numerals. Surfaces are white with neutral portfolio-style fills and one blue accent.

## Offline

Production builds register `public/sw.js`. Installation caches all craft pages plus their scripts, styles, and fonts; shared URL navigations reuse the cached page shell while retaining the bill in `?s=`. Offline use is ready after the worker finishes installing. Dev mode does not register it.

## Verification

`npm test` covers split calculations, legacy links, undo, copied source, and offline shell installation. `npm run build` checks TypeScript and all routes. Browser checks cover the complete flow, sharing fallback, Lunas undo, reduced motion, 320/390/768px layouts, and offline reload. Keyboard positioning, safe areas, vibration, and frame rate still need real-device testing.

Share links are snapshots: paid changes on another phone stay on that phone until it shares an updated link.
