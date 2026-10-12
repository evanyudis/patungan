# Patungan v4 craft audit

Base: `305093e`. This pass preserves the four-step flow, split logic, URL state, and tests.

## Registry guidance

Read in full and saved under gitignored `.skills/`: [impeccable](https://www.ui-skills.com/skills/pbakaus/impeccable), [better-ui](https://www.ui-skills.com/skills/jakubkrehel/better-ui), [interaction-design](https://www.ui-skills.com/skills/wshobson/interaction-design). No swaps. Impeccable context allows narrow refinement using incumbent code; its polish and craft-floor references were read. The pinned POS aesthetic overrides general font/style preferences. Inspected current code and rendered 390×844 app and craft receipt.

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| Medium | `globals.css` thermal styles; `printed-receipt.tsx`; printer demo | Receipt inherits Inter with decorative heading tracking | Dedicated monospace font, consistent uppercase POS layout, five-font lab | Impeccable: same-role type and material must be coherent, following the brief. |
| Medium | `globals.css` item/total columns; `printed-receipt.tsx` | Proportional columns, oversized totals, arbitrary word wrapping | Character-based amount/QTY columns, right-aligned numbers, ellipsis for names/items | Impeccable craft floor: real content must fit every viewport. |
| Medium | App receipt and craft demo | CSS dashed separators, sentence-case sections, different demo/footer structures | Character dividers, dotted leaders, shared receipt conventions and orderly footer | Impeccable: material details should come from the subject, rather than generic app surfaces. |
| Medium | `rolling-number.tsx` | Inter override and proportional digit/punctuation cells | Receipt font inheritance, fixed character cells there, instant reduced-motion swap | Impeccable: numeric layout and font loading must avoid shifts. Interaction-design: legible state feedback. |
| Medium | `globals.css` paper/slot | Fixed percentage zigzag, several stacked shadows | Repeatable edge, crisp near-black ink, one inner shadow and hairline | Better-ui: structural borders and deliberate depth. Optional grain omitted for crispness. |
| Medium | Global button active rule; app actions | Every press fades, mixed scales, filled secondary add-item button | One primary bottom action with disabled-safe press feedback; text secondary actions | Better-ui: consistent press states, no disabled scaling. Interaction-design: purposeful feedback. |
| Medium | Global reduced-motion reset; chips/printer | All durations forced to 1ms, ungated chip press scaling | Per-interaction alternatives: printer fade, instant numbers, chip/undo fades, static switches/press | Better-ui: gate movement and preserve gentle feedback. Brief overrides interaction-design's example global reset. |
| Low | Root colour/easing tokens, hover-lift, craft wrappers | Duplicate white/fill/easing aliases, unused lift, repeated demo shadows | Only used semantic tokens, no decorative lift, quieter surfaces | Impeccable: remove obsolete styles and duplication. Interaction-design: motion needs a purpose. |
| Low | StepIntro, row labels, item/fee groups | Weak title hierarchy, scattered medium weights, full-width separators | Deliberate 400/600 hierarchy, 17px body, 13px footnotes, inset hairlines/aligned values | Impeccable: type and grouping clarify the task. Better-ui: consistent density. |
| Medium | `receipt-printer.tsx` | JS-driven transform feed, permanent will-change, abrupt reduced-motion reveal | Compositor transform feed, steady steps capped to 1.2–2s, interruptible skip, fade alternative | Interaction-design: performance first, interruptible, never block input. Better-ui: hint only changing properties. |

## Checks

Existing tests/build; app, craft and five lab candidates at 390×844 and 360×780 with long names and wide amounts; skip, scrolling, reprint, reduced motion, focus and font network scope. Android hardware frame rate remains a device check.

## Completed checks

- All 19 existing tests passed; production build generated all nine pages, including the lab. Tests and `lib/split.ts` have no diff from `305093e`.
- UI detector: no mechanical findings. One batched production-browser inspection covered 390×844, 360×780, and the desktop lab; no page errors or receipt-column overflow. Long names ellipsize; Rp123.456.789 stays on one line. All five candidates render the same lab receipt.
- Only Inter was requested during steps 1–3. DotGothic16 loads with receipt paper; the other candidates load on the lab. DotGothic16 won the visual comparison for its compact raster-shaped letterforms; VT323 is noticeably smaller at the same CSS size and the other three read as typewriter/code fonts.
- Native transform feed completes within the requested cap; tap/skip immediately finishes, reprint is reversible, and scrolling leaves the slot stationary. Reduced motion uses a 150ms opacity reveal and instant numeric changes.
- Final visual fixes: native synthetic weight for the single-weight DotGothic16 totals, darker secondary text on grouped fills, and accent-coloured keyboard focus. Grain was omitted to keep the ink crisp.
- Hardware-only: sustained frame rate and native keyboard/safe-area feel on a mid-range Android were not verified in this environment.
