# Patungan v6 verification

Base: `polish/v5` at `d02a390`. Branch: `polish/v6`. PR target: `polish/v5`.

## 1. Primitives and tokens

The actual shadcn CLI initialized Tailwind v4, neutral CSS variables, Radix, and `@/components/ui`, then installed button, input, label, toggle, toggle-group, switch, badge, card, accordion, and sonner. Generated defaults were adjusted to Inter, 44px targets, neutral focus, precise transitions, and 0.96 presses. The CLI's extra theme/animation/helper packages were removed; runtime additions are Radix, cva, clsx, tailwind-merge, and sonner. Recovery uses the permitted inline Card status with Undo.

App and craft controls use these primitives. Receipt details use a controlled multiple Accordion with expand-all and synchronous beforeprint expansion/restoration. Legacy row, segmented, primary-action, details, and switch implementations are gone. Craft copy sources retain public UI imports and explain the host requirement; public component props and controlled/uncontrolled behavior remain supported.

One OKLCH semantic token set supplies chrome. DotGothic16 applies on thermal paper only. Measured muted contrast is 6.83:1 on white and 5.98:1 on cards. Numeric receipt notes, digital link and receipt id are 16px; totals are 20px. At 360px, GRAND TOTAL's label uses 16px while its number stays 20px so both fit.

## 2. Physical printer

Paper feeds downward from its tucked position through an overflow-clip window whose top aligns with the slot centerline. Full paper height is reserved from the first frame on white. Slot/lip sit above the paper; the paper is 16px narrower than the slot. The growing shadow is confined to the bottom edge. The existing measured CTA origin still hands the printer wrapper into the slot over 350ms; the paper feed remains a separate compositor transform.

## 3. Choreography and fallbacks

- Head wake starts at 120ms. Feed starts at 240ms, uses measured 3px boundaries grouped into at most 18 advances, and finishes within 2.2 seconds including wake. Holds shorten before feeds (40ms/60ms floors). Reprints use 450ms.
- One WAAPI paper animation combines feed and a 4° lean; delayed row opacity animations develop ink as rows cross the head. Holds shiver the slot. Final sway is 520ms, or 200ms after skip. Shadow animates opacity only.
- Twelve 3ms vibration calls maximum follow the compositor clock, then one `[8,40,12]` completion pattern. Feature detection handles unsupported browsers.
- Paper, CTA, skip, wheel, touchmove, and scroll keys finish every print animation. Synthetic scroll does not. Back/Ubah cancel animations and leave. Heading focus remains on the receipt.
- Reduced motion uses a 200ms paper fade with full ink, static numbers, no travel/sway/shiver, and no print haptics. Gentle crossfades follow the explicit Patungan choice.
- Cross-step person layoutIds are removed. Up to six chips fade in with 30ms spacing; selected chips move locally with layout position. Running total continues to crossfade instead of morphing into the receipt, avoiding competition with print.

### References

1. [60fps.design: Run Receipt Scroll Animation](https://60fps.design/shots/run-receipt-scroll-animation): slot masking and continuous paper travel.
2. [dqnamo: Receipt Printer](https://www.dqnamo.com/experiments/receipt-printer): feed-and-hold transform sequence and restrained curves.
3. [GSAP Vault: Receipt Printer Scroll](https://gsapvault.com/effects/receipt-printer-scroll): developing ink, lean, settling sway.
4. [intframe/thermal-receipt](https://github.com/intframe/thermal-receipt): line development and 3px step quantization.
5. [GODRICH: CSS Receipt](https://godrichstory.com/en/posts/css-receipt-thermal-print-tear-barcode-curl-split-scenes/): 160ms ink development and small head shiver.
6. [Manniche: UI Receipt Printer](https://mikkelmanniche.dk/en/lab/ui/receipt-printer): simple black slot and reduced motion.

The browser text tool retrieved references 2–4. References 1, 5 and 6 were inaccessible through that tool; their design directions come from the supplied brief. No tear interaction was implemented.

## 4. Review fixes and evidence

- Font gate settles after 1500ms, including a never-resolving promise. The receipt remains available in Courier New with `Font struk belum termuat` and Coba lagi. Retry preserves visible paper.
- Price caret retains its digit position from the right. Typing 35000 gives 35.000; inserting 7 after 35 gives 357.000 with the caret after 7. Percentage inputs support a draft, visible border and overlaid suffix.
- Scroll positions are saved per step and restored in the incoming layout effect. Forward starts at top. Header and CTA persist; quick Back→Lanjut retargets and lands on the right heading. Label exits are 110ms, total exits 140ms.
- Exactly one payer toggle is pressed. Filled payer shows Check and Yang bayar; other toggles show Jadikan pembayar. Removal and Undo still work.
- Bottom-bar ResizeObserver supplies height + 24px + safe inset. At 390×844 and 360×740, the footer clears the full bar. Nine long names and Rp123.456.789 fit at 360px, with no inner scrollbar.
- Shared URL opens in a fresh profile. Clipboard sharing works. Accessibility snapshot exposes one currency label, with hidden digit reels. All four craft routes and the five-font lab work.
- Production Chromium trace: **zero Layout and zero Paint events during the steady 500–2000ms feed window**. Setup/entry still perform layout and paint. This is emulation evidence, not proof of Android frame rate.

### Commands

- `npm test`: **29 passed, 0 failed**. [Full output](test-output.txt)
- `npm run lint`: TypeScript and CSS duplicate check passed. [Full output](lint-output.txt)
- `npm run build`: successful, all 9 static pages generated. [Full output](build-output.txt)
- GitHub Checks runs these commands; there are no deployment steps.

### Review media, 390px

| Surface | v5 | v6 |
| --- | --- | --- |
| Participants | [Before](before-people-390.png) | [After](after-people-390.png) |
| Receipt | [Before](before-receipt-390.png) | [After](after-receipt-390.png) |

[Normal print GIF](print-normal-390.gif) · [Reduced-motion GIF](print-reduced-390.gif) · [Footer clearance](after-footer-390.png) · [Font fallback](font-fallback-390.png)

Browser scripts require an existing Playwright installation and system Chromium. Start the production server on port 3100, then run `PLAYWRIGHT_MODULE=/path/to/playwright node docs/reviews/v6/browser-check.cjs` (and browser-edge-check.cjs/browser-performance.cjs). `PATUNGAN_URL` can override the origin. No Playwright dependency was added to the app. Reports: [mobile](browser-report.json), [edge cases](edge-report.json), [performance/contrast/haptics](performance-report.json).

## Real-device checks still needed

Android pulse feel and sustained frame rate on a mid-range phone; iOS numeric/decimal keyboard, zoom and safe areas; VoiceOver/TalkBack pronunciation and focus; DotGothic sharpness during the lean; browser address-bar/keyboard dismissal behavior. Emulation confirms handlers and layout, not these hardware properties.
