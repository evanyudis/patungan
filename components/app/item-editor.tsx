"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useReducedMotion } from "motion/react";
import { ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { applyRowPatch, formatRupiah, parseQtyLabel, parseRupiah } from "@/lib/entry";
import { calculateSplit, createId, currency, type BillItem, type SplitState } from "@/lib/split";

export const rowRenderCounts: Record<string, number> = {};

const ease = [0.32, 0.72, 0, 1] as const;

export function blankItem(): BillItem {
  return { id: createId("item"), label: "", amount: 0, quantity: 1, people: [] };
}

function rubber(dx: number, width: number) {
  if (dx >= 0) return width * 0.25 * (1 - Math.exp(-dx / width));
  const left = -dx;
  const limit = width * 0.85;
  if (left <= limit) return -left;
  return -(limit + width * 0.15 * (1 - Math.exp(-(left - limit) / (width * 0.2))));
}

export function ItemEditor({ items, onChange, onRemove }: {
  items: BillItem[];
  onChange: (items: BillItem[]) => void;
  onRemove: (id: string, reason: "swipe" | "blur") => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const itemsRef = useRef(items);
  const onChangeRef = useRef(onChange);
  itemsRef.current = items;
  onChangeRef.current = onChange;
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;
  const commit = useCallback((id: string, patch: Partial<BillItem>) => {
    onChangeRef.current(applyRowPatch(itemsRef.current, id, patch));
  }, []);
  const remove = useCallback((id: string, reason: "swipe" | "blur") => onRemoveRef.current(id, reason), []);

  function addItem() {
    const created = blankItem();
    flushSync(() => onChangeRef.current([...itemsRef.current, created]));
    document.getElementById(`nama-${created.id}`)?.focus();
  }

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const first = itemsRef.current[0];
    if (first) document.getElementById(`nama-${first.id}`)?.focus({ preventScroll: true });
  }, []);

  function focusNext(id: string) {
    const list = itemsRef.current;
    const index = list.findIndex((item) => item.id === id);
    const following = list[index + 1];
    if (following) {
      document.getElementById(`nama-${following.id}`)?.focus();
      return;
    }
    const created = blankItem();
    flushSync(() => onChangeRef.current([...list, created]));
    document.getElementById(`nama-${created.id}`)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter") return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const id = target.dataset.rowid;
    const field = target.dataset.field;
    if (!id || !field) return;
    event.preventDefault();
    if (field === "name") {
      const item = itemsRef.current.find((entry) => entry.id === id);
      const parsed = item ? parseQtyLabel(item.label) : null;
      if (parsed) flushSync(() => commit(id, { label: parsed.label, quantity: parsed.quantity }));
      document.getElementById(`harga-${id}`)?.focus();
      return;
    }
    if (field === "qty") {
      document.getElementById(`harga-${id}`)?.focus();
      return;
    }
    focusNext(id);
  }

  return (
    <form noValidate onSubmit={(event) => event.preventDefault()} onKeyDown={onKeyDown}>
      {items.length === 0 ? <p className="pb-3 text-[15px] text-muted-foreground">Belum ada menu.</p> : null}
      <ul className="divide-y divide-[rgba(0,0,0,.08)]">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} commit={commit} onRemove={remove} reduced={reduced} />
          ))}
        </AnimatePresence>
      </ul>
      <Button type="button" variant="outline" className="mt-3 h-11 w-full" onClick={addItem}>+ Tambah item</Button>
    </form>
  );
}

const ItemRow = memo(function ItemRow({ item, commit, onRemove, reduced }: {
  item: BillItem;
  commit: (id: string, patch: Partial<BillItem>) => void;
  onRemove: (id: string, reason: "swipe" | "blur") => void;
  reduced: boolean;
}) {
  rowRenderCounts[item.id] = (rowRenderCounts[item.id] ?? 0) + 1;
  if (typeof window !== "undefined") (window as unknown as { __rowRenders?: typeof rowRenderCounts }).__rowRenders = rowRenderCounts;
  const x = useMotionValue(0);
  const present = useIsPresent();
  const priceRef = useRef<HTMLInputElement>(null);
  const track = useRef<{ x: number; y: number; lastX: number; lastT: number; pointer: number; lock: "x" | "y" | null } | null>(null);
  const low = (item.confidence ?? 100) < 70;
  const qty = item.quantity ?? 1;
  const line = item.amount > 0 ? item.amount * qty : 0;
  const field = "h-11 bg-transparent text-base shadow-none";
  const warn = low ? "shadow-[inset_0_-2px_0_oklch(0.72_0.14_75)]" : "";

  useLayoutEffect(() => {
    if (present) x.set(0);
  }, [present, x]);

  useLayoutEffect(() => {
    const input = priceRef.current;
    if (!input || document.activeElement !== input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  });

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    track.current = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastT: event.timeStamp, pointer: event.pointerId, lock: null };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const origin = track.current;
    if (!origin || origin.pointer !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (!origin.lock) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      origin.lock = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (origin.lock === "y") return;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* A pointer the browser did not arm cannot be captured. */ }
    }
    if (origin.lock !== "x") return;
    x.set(rubber(dx, event.currentTarget.getBoundingClientRect().width || 1));
    origin.lastX = event.clientX;
    origin.lastT = event.timeStamp;
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const origin = track.current;
    track.current = null;
    if (!origin || origin.lock !== "x") return;
    const width = event.currentTarget.getBoundingClientRect().width || 1;
    const dt = Math.max(16, event.timeStamp - origin.lastT);
    const velocity = ((event.clientX - origin.lastX) / dt) * 1000;
    const projected = x.get() + velocity * 0.2;
    if (projected < -width * 0.4) {
      x.set(0);
      onRemove(item.id, "swipe");
      return;
    }
    void animate(x, 0, { type: "spring", duration: 0.3, bounce: 0, velocity });
  }

  function onRowBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    const parsed = parseQtyLabel(item.label);
    if (parsed) commit(item.id, { label: parsed.label, quantity: parsed.quantity });
    else if (!item.label.trim() && !item.amount) onRemove(item.id, "blur");
  }

  return (
    <motion.li
      data-row={item.id}
      layout="position"
      className="relative overflow-hidden"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: reduced ? 0.12 : 0.15 } }}
      transition={{ duration: 0.15, ease, layout: { type: "spring", duration: 0.3, bounce: 0 } }}
    >
      <span className="absolute inset-y-0 right-0 flex w-24 items-center justify-center text-[13px] text-destructive">Hapus</span>
      <motion.div
        style={{ x }}
        className="relative w-full bg-background py-2"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onBlur={onRowBlur}
      >
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={`nama-${item.id}`}>Nama</label>
          <Input id={`nama-${item.id}`} name={`menu-${item.id}`} data-rowid={item.id} data-field="name" value={item.label} placeholder="Nama menu" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="sentences" enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => commit(item.id, { label: event.target.value })} className={`${field} min-w-0 flex-1 ${warn}`} />
          <label className="sr-only" htmlFor={`qty-${item.id}`}>Jumlah</label>
          <Input id={`qty-${item.id}`} name={`qty-${item.id}`} data-rowid={item.id} data-field="qty" inputMode="numeric" pattern="[0-9]*" value={String(qty)} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => { const quantity = Number(event.target.value.replace(/\D/g, "")); if (Number.isSafeInteger(quantity) && quantity > 0) commit(item.id, { quantity }); }} className={`${field} w-14 px-1 text-center tabular-nums`} />
          <label className="sr-only" htmlFor={`harga-${item.id}`}>Harga</label>
          <span className="relative w-[8.5rem] shrink-0">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base text-muted-foreground">Rp</span>
            <Input ref={priceRef} id={`harga-${item.id}`} name={`harga-${item.id}`} data-rowid={item.id} data-field="price" inputMode="numeric" pattern="[0-9]*" value={formatRupiah(item.amount)} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => commit(item.id, { amount: parseRupiah(event.target.value) })} className={`${field} pl-9 text-right tabular-nums ${warn}`} />
          </span>
        </div>
        {line > 0 ? <p className="mt-1 text-right text-[13px] tabular-nums text-muted-foreground">{currency.format(line)}</p> : null}
      </motion.div>
    </motion.li>
  );
});

function feeBit(label: string, pct: number, amount: number) {
  if (pct > 0) return `${label} ${pct}%`;
  if (amount > 0) return `${label} ${currency.format(amount)}`;
  return `${label} —`;
}

export function ItemTotals({ state, onPatch }: { state: SplitState; onPatch: (patch: Partial<SplitState>) => void }) {
  const result = useMemo(() => calculateSplit(state), [state]);
  const [open, setOpen] = useState(false);
  const discount = state.discount ?? 0;
  const food = Math.max(0, result.base - discount);
  const serviceAdded = state.serviceIncluded ? 0 : ((state.serviceAmount ?? 0) > 0 ? (state.serviceAmount ?? 0) : food * (state.servicePct / 100));
  const taxBase = state.taxIncluded ? result.base : food + serviceAdded;
  const summary = `${feeBit("Pajak", state.taxPct, state.taxAmount ?? 0)} · ${feeBit("Service", state.servicePct, state.serviceAmount ?? 0)} · ${discount > 0 ? `Diskon ${currency.format(discount)}` : "Diskon —"}`;
  return (
    <>
      <button type="button" role="button" className="mb-2 flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-muted px-3 py-2 text-left transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.98] active:bg-accent" aria-haspopup="dialog" aria-expanded={open} aria-label={`Pajak, service & diskon, total ${currency.format(result.roundedTotal)}`} onClick={() => setOpen(true)}>
        <ChevronUp className="size-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-foreground">Pajak, service & diskon</span>
          <span className="block truncate text-[13px] tabular-nums text-muted-foreground">{summary}</span>
        </span>
        <span className="shrink-0 text-[15px] text-foreground">Total <TotalTick value={result.roundedTotal} /></span>
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="rounded-t-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetTitle className="px-1 pt-4 text-[17px]">Biaya</SheetTitle>
          <FeeField label="Pajak" pct={state.taxPct} amount={state.taxAmount ?? 0} base={taxBase} onPct={(taxPct) => onPatch({ taxPct, taxAmount: 0 })} onAmount={(taxAmount) => onPatch({ taxAmount, taxPct: 0 })} />
          <FeeField label="Service" pct={state.servicePct} amount={state.serviceAmount ?? 0} base={result.base} onPct={(servicePct) => onPatch({ servicePct, serviceAmount: 0 })} onAmount={(serviceAmount) => onPatch({ serviceAmount, servicePct: 0 })} />
          <DiscountField amount={discount} base={result.base} onAmount={(next) => onPatch({ discount: next })} />
          <Button type="button" className="h-11 w-full text-[17px]" onClick={() => setOpen(false)}>Selesai</Button>
        </SheetContent>
      </Sheet>
    </>
  );
}

function FeeField({ label, pct, amount, base, onPct, onAmount }: {
  label: string; pct: number; amount: number; base: number; onPct: (value: number) => void; onAmount: (value: number) => void;
}) {
  const detectedRp = amount > 0 && pct === 0;
  const [mode, setMode] = useState<"pct" | "rp">(detectedRp ? "rp" : "pct");
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => { setMode(detectedRp ? "rp" : "pct"); }, [detectedRp]);
  const committed = mode === "rp" ? (amount ? formatRupiah(amount) : "") : (pct ? String(pct) : "");
  function choose(next: "pct" | "rp") {
    if (next === mode) return;
    setDraft(null);
    setMode(next);
    if (next === "rp") onAmount(Math.max(0, Math.round((base * pct) / 100)));
    else onPct(base > 0 ? Math.round((amount / base) * 1000) / 10 : 0);
  }
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[15px]">{label}</span>
      <Input inputMode={mode === "rp" ? "numeric" : "decimal"} autoComplete="off" autoCorrect="off" spellCheck={false} value={draft ?? committed} aria-label={label} onFocus={() => setDraft(committed)} onBlur={() => setDraft(null)} onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (mode === "rp") onAmount(parseRupiah(text));
        else {
          const parsed = text.replace(",", ".");
          if (parsed === "") { onPct(0); return; }
          const number = Number(parsed);
          if (Number.isFinite(number) && number >= 0) onPct(number);
        }
      }} className="h-11 min-w-0 flex-1 text-right text-base tabular-nums" />
      <Segmented label={label} mode={mode} onChoose={choose} />
    </div>
  );
}

function DiscountField({ amount, base, onAmount }: { amount: number; base: number; onAmount: (value: number) => void }) {
  const [mode, setMode] = useState<"pct" | "rp">("rp");
  const [draft, setDraft] = useState<string | null>(null);
  const pct = base > 0 && amount > 0 ? Math.round((amount / base) * 1000) / 10 : 0;
  const committed = mode === "rp" ? (amount ? formatRupiah(amount) : "") : (pct ? String(pct) : "");
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[15px]">Diskon</span>
      <Input inputMode={mode === "rp" ? "numeric" : "decimal"} autoComplete="off" autoCorrect="off" spellCheck={false} value={draft ?? committed} aria-label="Diskon" onFocus={() => setDraft(committed)} onBlur={() => setDraft(null)} onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (mode === "rp") onAmount(parseRupiah(text));
        else {
          const parsed = text.replace(",", ".");
          if (parsed === "") { onAmount(0); return; }
          const number = Number(parsed);
          if (Number.isFinite(number) && number >= 0) onAmount(Math.round((base * number) / 100));
        }
      }} className="h-11 min-w-0 flex-1 text-right text-base tabular-nums" />
      <Segmented label="Diskon" mode={mode} onChoose={(next) => { setDraft(null); setMode(next); }} />
    </div>
  );
}

function Segmented({ label, mode, onChoose }: { label: string; mode: "pct" | "rp"; onChoose: (mode: "pct" | "rp") => void }) {
  const button = (value: "pct" | "rp", text: string) => (
    <button type="button" aria-pressed={mode === value} className={`min-h-11 min-w-11 rounded-md px-3 text-[13px] ${mode === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`} onClick={() => onChoose(value)}>{text}</button>
  );
  return <div role="group" aria-label={`${label} satuan`} className="flex shrink-0 rounded-lg bg-muted p-1">{button("pct", "%")}{button("rp", "Rp")}</div>;
}

function TotalTick({ value }: { value: number }) {
  const first = useRef(true);
  const skip = first.current;
  if (first.current) first.current = false;
  return <motion.span key={value} initial={skip ? false : { opacity: 0.35 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }}>{currency.format(value)}</motion.span>;
}
