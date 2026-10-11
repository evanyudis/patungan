# Patungan

Tiny split-bill app for a portfolio playground. No backend, no login, no analytics.

## Run

```bash
npm install
npm run dev
```

In this sandbox, file watching can hit `EMFILE`; `npm run build && npm start` is the verified local path.

Build:

```bash
npm run build
```

## State format

The whole bill is encoded in the `s` query parameter as `encodeURIComponent(JSON.stringify(state))`. Paid status is part of that same state and is also stored in `localStorage` as `patungan:last-state`, so the last bill comes back if the URL has no state.

## Craft

`/craft` lists five standalone components from `components/craft/*.tsx`. A prebuild script reads those files and writes `lib/generated/craft-source.ts`, which powers the Copy code button and works during `next build`. I used plain TSX instead of MDX to keep the project small and avoid a content pipeline for five short entries.

## Fonts

Cabinet Grotesk and Ioskeley Mono are not fetched because they are not reliably free/public from a package source. The app uses free Google-hosted Geist Sans and Geist Mono via `next/font/google`; Geist Pixel is skipped for the same "no paid/unclear font fetch" rule.

## Offline

Production builds register `public/sw.js`, which caches the shell and runtime GET requests after load. Dev mode does not register it.
