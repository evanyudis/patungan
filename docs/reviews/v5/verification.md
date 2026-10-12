# Patungan v5 verification

Base: `bfec6e2`, branch `polish/v5`, PR target `polish/receipt-font`.

## Scope and signature

The thermal receipt remains the single visual signature: DotGothic16, dotted rules, and the print feed. The first subtraction pass removed implicit participants/assignments, the Craft link, swipe hint, and rounding explanations. The second consolidated fee status into the group summary and made the full receipt a native document with collapsible details. The app has no screenshot/export feature; the PNG files here are review evidence only.

## Continuity decisions

- Header and CTA keep their DOM identity. The keyed step body enters with a 24px direction-aware spring (350ms, zero bounce); exits take 250ms. Title and CTA labels crossfade for 150ms.
- The first item's chips share person layout identities for up to six participants. Larger groups use the body transition. Layout movement sits on a wrapper, so the button's 150ms, 0.96 CSS press state is independent of Motion's inline transform.
- Running total and receipt GRAND TOTAL use 200ms crossfades. A travelling total would compete with the paper's clipping reveal, so no shared layout identity is used for that pair.
- Slot and paper start from the measured CTA top edge. The full document reveals without animating height; the CTA label becomes Bagikan struk while the button remains available.
- Reduced motion deliberately keeps gentle crossfades: 150ms for steps/labels and 200ms for print, with no chip layout travel or numeric rolling. This follows the prompt's explicit choice over the stricter no-fade guideline.
- Exiting steps are inert. New headings receive focus when entry begins. The name input autofocuses only on the initial non-touch load.

## Automated and browser checks

- `npm test`: 25 passed, 0 failed. Covers empty participants, second-person payer rounding, included/excluded fee combinations and odd totals, legacy Aku/invalid payers, assignment validation, price input modes, receipt order/default collapsed details, accessible totals, copyable craft source, and offline shell.
- `npm run lint`: existing TypeScript compiler, type checks and unused-symbol checks; no dependency added.
- `npm run build`: all nine static pages generated, including existing craft and lab routes.
- Chromium mobile emulation: 390×844 and 360×740. Fresh empty bill; Fara/Dimas/Sari; payer changes; removal and undo; no default item assignees; formatted 35.000 input and numeric input mode; exact unassigned-item CTA copy; header/CTA identity; rapid forward/back focus and inert exits; native details and expand-all; 16px amounts/20px totals; silent rounding; clipboard sharing and fresh-profile shared links; one document scrollbar; footer above CTA.
- Regression: returning from participants to already valid items advances one step only. The click's default action is cancelled before the persistent CTA changes into a submit control; Enter on items/fees still submits the forms.
- Delayed fonts under simulated slow 3G: receipt paper appears with DotGothic16 already loaded. No fallback-first paper frame.
- Reduced-motion emulation: only opacity animations during navigation; print is a fade and numeric reels are static.
- Long names, eight/nine participants, and Rp123.456.789: receipt columns stay within the paper and the footer clears the CTA. Shared chip travel is disabled beyond six.
- Accessibility tree: grand total is one named image, for example `Rp 120.750`, with no digit-reel enumeration. Native print temporarily opens details and restores their prior state.
- All four craft routes still work with the existing APIs, including reprint/skip, uncontrolled assignment chips, and person swipe removal/undo.

## Real-device checks

Native iOS/Android keyboard appearance and zoom, safe-area behavior, sustained frame rate, QR camera scanning, and VoiceOver/TalkBack pronunciation still require physical devices.

## Screenshots (390px)

| Surface | v4 | v5 |
| --- | --- | --- |
| Participants | [Before](before-people-390.png) | [After](after-people-390.png) |
| Receipt | [Before](before-receipt-390.png) | [After](after-receipt-390.png) |
