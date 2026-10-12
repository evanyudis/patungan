# Patungan v7 verification

Branch `redesign/v7` from `polish/v6`. PR target: `polish/v6`.

## What shipped

Six steps: Mulai, Pindai, Teman, Siapa makan apa, Pajak & service, Struk. Header, five dots, and the bottom CTA stay put. Step motion is the v6 24px slide and fade.

Scan runs in the browser. `tesseract.js` is a dynamic import after a photo is chosen. It is not in the initial page scripts. Worker, core, and `ind`/`eng` traineddata are self-hosted under `/tesseract/`. The photo is an object URL and is never stored. Ambil Foto is the only control with `capture=environment`.

Discount is pro-rata on each person's pre-fee subtotal. The share codec is `v4.`. Older `v3.` links still decode. Bagi Rata assigns everyone and restores the previous assignment when turned off. Detected tax and service skip the fee step.

## Print

Paper still feeds downward from `translateY(-100% - 6px)` to `translateY(0)` through an overflow-clip window. Slot and lip sit above the paper. The paper is 16px narrower than the slot. The reserved area is page white.

v7 adds the white terminal card, a 12px `#1b1c1f` slot, `Mencetak…` / `Selesai`, a longer hold on each person summary, and a GRAND TOTAL roll when that row's develop step starts. Reprint is one 450ms feed. Tap, wheel, touchmove, and scroll keys call `animation.finish()`. A synthetic `scroll` event does not. Reduced motion is a 200ms opacity fade with an identity transform.

### References

1. [60fps.design: Run Receipt Scroll Animation](https://60fps.design/shots/run-receipt-scroll-animation) — slot mask and continuous roll.
2. [dqnamo: Receipt Printer](https://www.dqnamo.com/experiments/receipt-printer) — stepped translateY and the feed curves.
3. [GSAP Vault: Receipt Printer Scroll](https://gsapvault.com/effects/receipt-printer-scroll) — ink, lean, settle sway.
4. [intframe/thermal-receipt](https://github.com/intframe/thermal-receipt) — develop and 3px quantization. Height animation was not used.
5. [GODRICH: CSS Receipt](https://godrichstory.com/en/posts/css-receipt-thermal-print-tear-barcode-curl-split-scenes/) — timing and head shiver. The paper does not move sideways.
6. [Manniche: UI Receipt Printer](https://mikkelmanniche.dk/en/lab/ui/receipt-printer) — black slot and reduced motion.

No tear animation.

## Commands

- `npm test`: 36 passed, 0 failed. [Output](test-output.txt)
- `npm run lint`: TypeScript and CSS duplicate check passed. [Output](lint-output.txt)
- `npm run build`: 9 static pages. [Output](build-output.txt)
- Mobile Chromium at 390×844 and 360×740: [script](browser-check.cjs), [report](browser-report.json)
- Lighthouse 11.7.1 PWA score **1**. Installable manifest, service worker, maskable icon, splash, and theme color passed. Lighthouse 12 no longer ships the PWA category. [Summary](lighthouse-pwa.json)

The cafe fixture image recognized Paru Goreng, Sambal Ijo, and Es Teh (3/3). Batal hides the progress line. A blank photo shows the manual fallback. Offline reload after the first visit completes a manual bill and prints. A shared `v4.` link opens the receipt in a fresh profile. Craft routes return 200.

## Review media

[Mulai](01-mulai-390.png) · [Pindai](02-pindai-390.png) · [Teman](03-teman-390.png) · [Assign](04-assign-390.png) · [Biaya](05-biaya-390.png) · [Struk](06-struk-390.png)

[Resume](07-resume-390.png) · [OCR](08-ocr-390.png) · [OCR fallback](09-ocr-failed-390.png) · [Offline](10-offline-struk-390.png)

[Normal print](print-normal-390.gif) · [Reduced motion](print-reduced-390.gif)

360×740 shots: `01` through `06` with the `-360` suffix. Same script, same assertions: no page overflow, 16px inputs, paper 16px narrower than the slot, footer above the CTA.

## iPhone keyboard and Teman list

WebKit, Playwright iPhone 15 (393×659, iOS 26 UA), against the production build.

The edit sheet tracks `visualViewport`. Opening the keyboard (viewport height 360) keeps the sheet inside that height (`top: 0`, `height: 360`, `max-height: 360px`) with `transition: none`, so the height does not lag. The overlay covers the same rectangle. The footer CTA is `visibility: hidden` and `inert` while a sheet is open or an input is focused, so it does not climb over the sheet and the page padding does not jump. The sheet does not focus the name field on open. Item fields use `name="line-label"` / `line-price` / `line-qty` and `autocomplete="off"`. The person field is `teman-label`, also `autocomplete="off"`. Inputs stay at 16px. Touch focus draws no outline and no ring; a ring is reserved for `html[data-modality="keyboard"]`.

Teman is a vertical list: name field and add button, then rows with the initial, the full name, a payer button (filled wallet plus `Yang bayar`, one payer), and a 44px delete button. The cashier segmented control and the avatar × badges are gone. The header shows the five dots only; the step title is the page `h1`. Hapus item is a ghost text button.

[Sheet](ios-sheet-393.png) · [Keyboard](ios-sheet-keyboard-393.png) · [Teman](ios-teman-393.png)

The round control on the right edge of the Vercel preview is the preview toolbar, not a control in this app. Localhost has no extra fixed button.

## Real device still needed

Camera capture on iOS and Android. OCR speed on a mid-range Android, including the first traineddata download. Vibration feel. The install prompt and standalone display. VoiceOver and TalkBack on the scan sheet, payer control, and receipt. A real iPhone still needs to confirm the keyboard, the URL pill, and contact autofill. The WebKit run shrinks the visual viewport; it does not open the iOS keyboard or the contact autofill sheet.
