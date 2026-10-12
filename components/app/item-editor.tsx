"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { Input } from "@/components/ui/input";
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
    onChangeRef.current(applyRowPatch(itemsRef.current, id, patch, blankItem));
  }, []);
  const remove = useCallback((id: string, reason: "swipe" | "blur") => onRemoveRef.current(id, reason), []);

  useEffect(() => {
    const last = items[items.length - 1];
    if (!last) onChange([blankItem()]);
    else if (last.label.trim() || last.amount > 0) onChange([...items, blankItem()]);
  }, [items, onChange]);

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

  const filled = items.some((item) => item.amount > 0);
  return (
    <form noValidate onSubmit={(event) => event.preventDefault()} onKeyDown={onKeyDown}>
      {filled ? null : <p className="pb-3 text-[13px] text-muted-foreground">Ketik nama menu, Enter buat lanjut ke harga.</p>}
      <ul className="divide-y divide-[rgba(0,0,0,.08)]">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} commit={commit} onRemove={remove} reduced={reduced} ghost={!item.label.trim() && item.amount === 0} />
          ))}
        </AnimatePresence>
      </ul>
    </form>
  );
}

const ItemRow = memo(function ItemRow({ item, commit, onRemove, reduced, ghost }: {
  item: BillItem;
  commit: (id: string, patch: Partial<BillItem>) => void;
  onRemove: (id: string, reason: "swipe" | "blur") => void;
  reduced: boolean;
  ghost: boolean;
}) {
  rowRenderCounts[item.id] = (rowRenderCounts[item.id] ?? 0) + 1;
  if (typeof window !== "undefined") (window as unknown as { __rowRenders?: typeof rowRenderCounts }).__rowRenders = rowRenderCounts;
  const x = useMotionValue(0);
  const priceRef = useRef<HTMLInputElement>(null);
  const track = useRef<{ x: number; y: number; lastX: number; lastT: number; pointer: number; lock: "x" | "y" | null } | null>(null);
  const low = (item.confidence ?? 100) < 70;
  const qty = item.quantity ?? 1;
  const line = item.amount > 0 ? item.amount * qty : 0;
  const field = "h-11 bg-transparent text-base shadow-none";
  const warn = low ? "shadow-[inset_0_-2px_0_oklch(0.72_0.14_75)]" : "";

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
      const finish = reduced ? Promise.resolve() : animate(x, -width, { type: "spring", duration: 0.2, bounce: 0, velocity });
      void Promise.resolve(finish).then(() => onRemove(item.id, "swipe"));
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
        className="relative bg-background py-2"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onBlur={onRowBlur}
      >
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={`nama-${item.id}`}>Nama</label>
          <Input id={`nama-${item.id}`} name={`menu-${item.id}`} data-rowid={item.id} data-field="name" value={item.label} placeholder={ghost ? "Nama menu" : "Nama"} autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="sentences" enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => commit(item.id, { label: event.target.value })} className={`${field} min-w-0 flex-1 ${warn}`} />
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

export function ItemTotals({ state, onPatch }: { state: SplitState; onPatch: (patch: Partial<SplitState>) => void }) {
  const result = useMemo(() => calculateSplit(state), [state]);
  const active = Boolean(state.taxPct || state.servicePct || state.taxAmount || state.serviceAmount);
  const [open, setOpen] = useState(active);
  return (
    <div className="mb-2 space-y-1 text-[13px] tabular-nums">
      <div className="flex items-baseline justify-between gap-3"><span>Subtotal</span><span>{currency.format(result.base)}</span></div>
      <button type="button" className="min-h-11 text-left text-primary" aria-expanded={open} onClick={() => setOpen((value) => !value)}>+ Pajak & service</button>
      {open ? (
        <div className="space-y-2 pb-1">
          <FeeLine label="Pajak" pct={state.taxPct} amount={state.taxAmount ?? 0} onPct={(taxPct) => onPatch({ taxPct, taxAmount: 0 })} onAmount={(taxAmount) => onPatch({ taxAmount, taxPct: 0 })} />
          <FeeLine label="Service" pct={state.servicePct} amount={state.serviceAmount ?? 0} onPct={(servicePct) => onPatch({ servicePct, serviceAmount: 0 })} onAmount={(serviceAmount) => onPatch({ serviceAmount, servicePct: 0 })} />
        </div>
      ) : null}
      {state.taxPct > 0 ? <div className="flex justify-between gap-3"><span>Pajak {state.taxPct}%</span></div> : null}
      {(state.taxAmount ?? 0) > 0 ? <div className="flex justify-between gap-3"><span>Pajak</span><span>{currency.format(state.taxAmount ?? 0)}</span></div> : null}
      {state.servicePct > 0 ? <div className="flex justify-between gap-3"><span>Service {state.servicePct}%</span></div> : null}
      {(state.serviceAmount ?? 0) > 0 ? <div className="flex justify-between gap-3"><span>Service</span><span>{currency.format(state.serviceAmount ?? 0)}</span></div> : null}
      <div className="flex items-baseline justify-between gap-3 text-[17px] text-foreground"><span>Total</span><TotalTick value={result.roundedTotal} /></div>
    </div>
  );
}

function FeeLine({ label, pct, amount, onPct, onAmount }: {
  label: string; pct: number; amount: number; onPct: (value: number) => void; onAmount: (value: number) => void;
}) {
  const [mode, setMode] = useState<"pct" | "rp">(amount > 0 && pct === 0 ? "rp" : "pct");
  const value = mode === "rp" ? (amount ? formatRupiah(amount) : "") : (pct ? String(pct) : "");
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0">{label}</span>
      <Input inputMode={mode === "rp" ? "numeric" : "decimal"} autoComplete="off" value={value} aria-label={label} onChange={(event) => {
        if (mode === "rp") onAmount(parseRupiah(event.target.value));
        else {
          const text = event.target.value.replace(",", ".");
          if (text === "") { onPct(0); return; }
          const number = Number(text);
          if (Number.isFinite(number) && number >= 0) onPct(number);
        }
      }} className="h-11 flex-1 text-right text-base tabular-nums" />
      <button type="button" className="min-h-11 min-w-11 text-[13px]" aria-label={`${label} ${mode === "pct" ? "persen" : "rupiah"}`} onClick={() => setMode((current) => (current === "pct" ? "rp" : "pct"))}>{mode === "pct" ? "%" : "Rp"}</button>
    </div>
  );
}

function TotalTick({ value }: { value: number }) {
  const first = useRef(true);
  const skip = first.current;
  if (first.current) first.current = false;
  return <motion.span key={value} initial={skip ? false : { opacity: 0.35 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }}>{currency.format(value)}</motion.span>;
}
