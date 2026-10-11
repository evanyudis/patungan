# Idea 01 — Patungan (split bill mini app + copyable craft components)

## Master prompt (paste into Codex / Cursor)

You are building **Patungan**, a tiny split-bill web app for Evan Yudistira's portfolio (https://www.evanyudis.com). Before writing any UI or motion code, load and follow every installed skill whose name starts with `emil-` (Emil Kowalski's design-engineering / animation skills). Apply their rules on easing, duration, springs, interruptibility, reduced motion, and "motion should feel, not show off". If a skill conflicts with this prompt on motion craft, the skill wins; on scope, this prompt wins.

### Why this exists (goal)
Evan is a Senior Product Designer and design-system lead who wants visitors to see he is also a **design engineer**. Patungan proves that in two ways:
1. A real, small, useful mini app people actually use with friends ("patungan" = chipping in to split a bill, very Indonesian). Same spirit as temutengah.jevanjovandy.com: one job, done well, shareable by link.
2. Every micro-interaction inside it is extracted as a standalone, copy-pasteable component on the portfolio's `/craft` page, in the style of rauno.me/craft and paco.me/craft.

Success = a friend can split a dinner bill in under 30 seconds on a phone, and a designer visiting `/craft` can copy a component and use it as-is.

### Scope v1
- Input: total (or line items), optional tax/service %, list of people (name chips).
- Assign items to people (tap chips), or split evenly.
- Result: per-person amount in Rupiah (`Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })`), rounding handled fairly (remainder goes to the payer, shown clearly).
- Share: state encoded in the URL (no backend, no login, no database). Opening the link shows the same receipt.
- "Lunas" (paid) toggle per person, saved in the URL/localStorage.
- Mobile-first, works offline once loaded. Indonesian UI copy, casual and warm.
- Out of scope v1: accounts, payments, QRIS, OCR receipt scanning, currency other than IDR.

### Signature micro-interactions (each also ships as a `/craft` component)
1. **Struk sobek (tear-off receipt):** the result receipt can be dragged down to tear along a perforated edge, like a boarding pass stub; the stub falls with physics and the remaining edge settles. Drag is interruptible and has a release threshold.
2. **Angka bergulir (rolling number):** amounts roll digit by digit when the split changes; no layout shift (tabular numerals).
3. **Chip meluncur:** name chips animate into the item they are assigned to, using shared layout transitions.
4. **Tombol Lunas:** press feedback (scale down, spring back), a check that draws in, subtle haptic via `navigator.vibrate` where supported.
5. **Add person:** new chip enters with height/opacity spring; delete with swipe and undo toast.

Every interaction must respect `prefers-reduced-motion` (swap to fades or instant), stay at 60fps on a mid-range Android, and never block input.

### Tech
- Next.js (App Router) + TypeScript + Tailwind, Motion (`motion/react`) for animation. No heavy deps.
- Hosted on Vercel at `patungan.evanyudis.com` as its own small project, OR as a route in the portfolio repo if simpler. Ask Evan before creating a new repo or Vercel project.
- Match portfolio fonts: Cabinet Grotesk, Ioskeley Mono for numbers, Geist Pixel for small accents.

### /craft entries
For each of the 5 interactions, create a self-contained component file (no app state dependencies) plus an MDX entry: live demo, one-line story ("kenapa dibikin"), date, and a **Copy code** button that copies the component source. Numbered grid layout like rauno.me/craft.

### Deliverables
1. Patungan app, working end to end with shareable link.
2. 5 standalone components + 5 `/craft` MDX entries.
3. Short README: what it is, how state is encoded in the URL, how to run.

### Rules
- Small PRs, one feature each. Don't touch other portfolio pages or the Momong repos.
- No secrets, no analytics, no backend.
- Before shipping publicly, show Evan a preview link.
