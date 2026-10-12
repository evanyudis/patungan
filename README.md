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
3. `Pajak & service` — 10% tax and 5% service defaults, each can be turned off.
4. `Struk` — per-person totals, `Lunas` tear-off rows, rounding note, share link.

The whole bill is encoded in the `s` query parameter as `encodeURIComponent(JSON.stringify(state))`. Split mode (`even` or `perItem`) and paid status are part of that same state and are also stored in `localStorage` as `patungan:last-state`, so the last bill comes back if the URL has no state. The current flow position is stored separately as `step=0..3`; old links that only contain `?s=` still decode, and complete old bills open on the receipt.

## Craft

`/craft` lists five standalone components from `components/craft/*.tsx`. A prebuild script reads those files and writes `lib/generated/craft-source.ts`, which powers the Copy code button and works during `next build`. The old `/craft/tear-receipt` slug redirects to `/craft/lunas-tear-row`. I used plain TSX instead of MDX to keep the project small and avoid a content pipeline for five short entries.

## Fonts

Cabinet Grotesk and Ioskeley Mono are not fetched because they are not reliably free/public from a package source. The app uses the installed OFL-licensed `geist` package via `next/font/local`: Geist Sans as the Cabinet-style fallback, Geist Mono as the numeric/Ioskeley-style fallback, and Geist Pixel for small accents and craft numbers.

## Offline

Production builds register `public/sw.js`, which caches the shell and runtime GET requests after load. Dev mode does not register it.
