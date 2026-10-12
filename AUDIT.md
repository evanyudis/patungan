# Audit

## `/`

- `components/app/patungan-app.tsx:123-163` shows mode, total, tax, and service before the app knows who is splitting. This violates HIG simplicity/familiarity and forms guidance: data entry should be staged with required data before progression. Fix: split the app into four steps with one primary action per step.
- `components/app/patungan-app.tsx:125-350` uses a wide two-column editor plus sticky receipt, so the phone flow has no clear start or end. This violates iOS reachability and wayfinding: people need to know where they are, what comes next, and how to get back. Fix: a single centered phone-width stack, iOS-like step header, back chevron, and URL-backed `step`.
- `components/app/patungan-app.tsx:140-163`, `165-244`, and `246-303` stack unrelated rounded cards with shadows. This reads generic/AI-made per emil-unslop-design: too many card surfaces and decorative depth cues. Fix: grouped inset lists with separators and restrained surfaces.
- `components/app/patungan-app.tsx:140-150` uses a segmented control visually, but it sits inside a larger settings card and is not the obvious decision point. HIG segmented controls should switch closely related choices that affect the current view. Fix: make it the first control in "Pesan apa aja?" and default to `Bagi rata`.
- `components/app/patungan-app.tsx:152-162` exposes tax and service immediately. HIG layout and entering-data prefer progressive disclosure for less-common options. Fix: put tax/service on their own step with enabled rows and editable defaults.
- `components/app/patungan-app.tsx:181-190`, `256-267`, and `372-390` mostly label inputs, but the flow relies on scattered fields instead of form submission. emil-forms says Enter should submit and progression should be disabled until required data exists. Fix: wrap name/item entry in forms, use `enterKeyHint`, and show a disabled primary reason.
- `components/app/patungan-app.tsx:352-367` mobile bottom bar always copies the link, even while the user is still editing. This violates one-primary-action-per-view. Fix: sticky bottom action advances the current step, then becomes `Bagikan` on the receipt.
- `app/globals.css:37-39` uses radial/linear background decoration. emil-unslop-design flags ornamental gradients/orbs as a generated UI tell. Fix: flat grouped-system background, one accent color, no glow/gradient.

## `/craft`

- `app/craft/page.tsx:7-18` uses a marketing-like headline/card grid for five small interactions. emil-unslop-design flags symmetric card grids chosen before content. Fix: numbered grouped list where each item is a row with a live demo, story, and date.
- `app/craft/page.tsx:18-28` wraps large demo cards in links, causing all demos to become pointer-disabled previews. This weakens the "working craft" promise. Fix: keep the listing calm and link rows; detail pages keep the live demos.
- `app/craft/[slug]/page.tsx:18-35` has a loose header, demo, and dark code block with little hierarchy. HIG layout/toolbars prefer concise navigation and grouped content. Fix: phone-width detail layout, compact back link, one-line story, live demo section, and Copy code near the title.
- Craft component wrappers like `components/craft/assigning-chips.tsx:17-18` and `components/craft/paid-button.tsx:10` repeat large rounded cards and shadows. This is the same generic depth cue issue. Fix: keep components self-contained, but tune surfaces to the shared grouped style.

## apple-design pass

- Removed the standalone drag-to-tear receipt because the gesture was extra work after the user already completed the bill; `Lunas` is now the cause of the tear, so feedback stays tied to the action.
- Replaced receipt tearing with row-level motion: unpaid rows detach downward through a perforated edge, the receipt closes the gap with layout animation, and the paid stub keeps the same row available for immediate stitch-back.
- Kept the motion brief and reversible: spring layout/transform/opacity only, haptic on tear and stitch, no input lockout, and `prefers-reduced-motion` falls back to simple fade/collapse.
- Tightened `/craft` around the new component and redirected the old slug so the gallery stays current without breaking old links.


## Master prompt v2 verification

- Fixed the enabled primary action's blank label and the missing-step parser that sent old complete links to step zero.
- Kept fees off initially; enabling uses 11% tax and 10% service.
- Reused person chips and assignment chips in the app; removal undo preserves later edits and stays available until used or replaced by another removal.
- Receipt rows show ordered items, rounded amounts, and the payer; paid stubs remain compact and tappable to undo.
- Replaced digit entrances with ten-digit reels; reduced motion skips travel.
- Gallery entries now have working demos on mobile, real source bundles, and companion CSS.
- Verified production browser flows, legacy receipt links, reduced motion, widths of 320/390/768px, and offline reloads. Native keyboard, safe areas, haptics, 60fps, and the human 30-second goal remain hardware/usability checks.


## v3 printed receipt

- Replaced the tear-off and paid-button entries with a stationary printer slot and reversible rubber stamp. The receipt is the only paper metaphor.
- Kept input navigation immediate. Print uses only counter-translated clipping layers, runs for at most two seconds, and can be skipped by touch, focus, or scrolling. Reduced motion reveals the paper immediately.
- Added quantity-aware shared item lines and included/added fee breakdowns; legacy bills retain their old schema defaults.
- Added stable print metadata and compact versioned URL sharing with local SVG QR generation. Old JSON links and craft routes remain supported.
- Retained offline shell precaching and copyable real component source. Device performance, native keyboard/safe-area behavior, and camera QR scanning remain physical-device checks.

## Printer focus — 2026-10-12

Removed Lunas controls, state, stamp component, craft entry, and offline route. Old URL payloads still decode, ignoring paid flags. Refined the stationary slot with a recessed gap, shallow cut paper edges, and a steady feed with brief pauses rather than equal movement/hold intervals. Receipt remains scrollable, skippable, and immediate with reduced motion.
