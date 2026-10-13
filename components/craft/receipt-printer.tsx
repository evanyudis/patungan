"use client";

import { Check } from "lucide-react";
import { useIsPresent } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Button } from "@/components/ui/button";

const STEP = 12;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pushFrame(frames: Keyframe[], transform: string, offset: number) {
  const last = Number(frames[frames.length - 1]?.offset ?? -1);
  const next = Math.min(1, Math.max(last + 0.0008, offset));
  if (next <= last) return;
  frames.push({ transform, offset: next });
}

function feedPlan(distance: number, duration: number) {
  const hidden = -distance;
  const count = Math.max(1, Math.ceil(Math.max(STEP, distance - 8) / STEP));
  const span = duration <= 0.5 ? Math.max(0.2, Math.min(0.5, duration)) : Math.min(4.6, Math.max(3, 2.15 + count * 0.02));
  const frames: Keyframe[] = [{ transform: `translateY(${hidden}px)`, offset: 0 }];
  const shake: Keyframe[] = [{ transform: "translateX(0px)", offset: 0 }];
  for (let index = 1; index <= count; index += 1) {
    const target = Math.max(hidden, Math.min(-8, hidden + index * STEP));
    const shift = index % 2 === 0 ? -1 : 1;
    pushFrame(frames, `translateY(${target}px)`, (index - 0.38) / count);
    pushFrame(shake, `translateX(${shift}px)`, (index - 0.38) / count);
    pushFrame(frames, `translateY(${target}px)`, index / count);
    pushFrame(shake, `translateX(${index === count ? 0 : shift}px)`, index / count);
  }
  pushFrame(frames, String(frames[frames.length - 1].transform), 1);
  pushFrame(shake, "translateX(0px)", 1);
  return { frames, shake, span };
}

const easeOut = "cubic-bezier(0.23,1,0.32,1)";
type ReceiptPrinterProps = ComponentProps<"div"> & {
  printKey?: number; duration?: number; layout?: "contained" | "document";
  origin?: { top: number; left: number; width: number };
  ready?: boolean; onPrintingChange?: (printing: boolean) => void;
  finishRef?: RefObject<(() => void) | null>;
};

export function ReceiptPrinter({ children, printKey = 0, duration = 1.5, className = "", layout = "contained", origin, ready = true, onPrintingChange, finishRef, ...props }: ReceiptPrinterProps) {
  const slot = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const completed = useRef(false);
  const rolled = useRef(false);
  const waitingSkip = useRef(false);
  const skipArmed = useRef(0);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const present = useIsPresent();
  const [printing, setPrinting] = useState(true);
  const callback = useRef(onPrintingChange);
  callback.current = onPrintingChange;

  const complete = useCallback((skipped = false) => {
    if (completed.current) return;
    completed.current = true;
    // Finish every compositor animation so the hand-off keeps its final value.
    animations.current.forEach((animation) => { try { animation.finish(); } catch { /* A detached animation may already be idle. */ } });
    if (!rolled.current) {
      rolled.current = true;
      window.dispatchEvent(new CustomEvent("patungan-grand-total", { detail: { roll: !skipped } }));
    }
    if (body.current) body.current.style.transform = "none";
    if (paper.current) {
      paper.current.style.transform = "translateY(0px)";
      paper.current.style.willChange = "auto";
      const heading = paper.current.querySelector<HTMLElement>("[data-step-heading]");
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active?.matches(".thermal-paper button, .thermal-paper a")) return;
        if (!skipped && active?.matches("button, a, input, textarea")) return;
        if (heading?.isConnected && !heading.closest("[inert]")) heading.focus({ preventScroll: true });
      });
    }
    if (!skipped && !prefersReducedMotion() && "vibrate" in navigator) navigator.vibrate(8);
    setPrinting(false);
    callback.current?.(false);
  }, []);
  const finish = useCallback(() => {
    if (completed.current) return;
    if (!readyRef.current) {
      waitingSkip.current = true;
      setPrinting(false);
      callback.current?.(false);
      return;
    }
    complete(true);
  }, [complete]);

  useLayoutEffect(() => {
    if (finishRef) finishRef.current = finish;
    return () => { if (finishRef) finishRef.current = null; };
  }, [finish, finishRef]);

  useLayoutEffect(() => {
    const sheet = paper.current;
    const head = slot.current;
    if (!sheet || !head || !present) return;
    if (!ready) {
      sheet.style.transform = "translateY(calc(-100% + 2px))";
      return;
    }
    const machine = sheet.closest<HTMLElement>(".printer");
    if (machine) machine.style.transform = "none";
    completed.current = false;
    rolled.current = false;
    setPrinting(true);
    callback.current?.(true);
    const paperHeight = Math.max(sheet.offsetHeight, 1);
    const distance = paperHeight - 2;
    sheet.style.willChange = "transform";
    sheet.style.transform = `translateY(${-distance}px)`;
    const grand = sheet.querySelector<HTMLElement>("[data-feed=grand]");
    let line = Number.POSITIVE_INFINITY;
    if (grand) {
      let top = 0;
      let node: HTMLElement | null = grand;
      while (node && node !== sheet) {
        top += node.offsetTop;
        const parent: Element | null = node.offsetParent;
        node = parent instanceof HTMLElement ? parent : null;
      }
      line = top + grand.offsetHeight;
    }
    let frame = 0;
    const watch = () => {
      if (rolled.current || completed.current) return;
      const value = new DOMMatrix(getComputedStyle(sheet).transform).m42;
      if (paperHeight + value >= line) {
        rolled.current = true;
        window.dispatchEvent(new CustomEvent("patungan-grand-total", { detail: { roll: true } }));
        return;
      }
      frame = requestAnimationFrame(watch);
    };
    if (waitingSkip.current || prefersReducedMotion()) {
      waitingSkip.current = false;
      complete(true);
    } else {
      const { frames, shake, span } = feedPlan(distance, duration);
      const playback = sheet.animate(frames, { duration: span * 1000, easing: "linear", fill: "forwards" });
      const buzz = body.current?.animate(shake, { duration: span * 1000, easing: "linear", fill: "forwards" });
      animations.current = buzz ? [playback, buzz] : [playback];
      playback.onfinish = () => {
        if (completed.current) return;
        if (body.current) body.current.style.transform = "none";
        const settle = sheet.animate([
          { transform: "translateY(-8px)", offset: 0 },
          { transform: "translateY(3px)", offset: 0.62 },
          { transform: "translateY(0px)", offset: 1 },
        ], { duration: 340, easing: "ease-out", fill: "forwards" });
        animations.current = [settle];
        settle.onfinish = () => { if (!completed.current) complete(false); };
      };
      if (origin && machine) {
        const offset = origin.top - head.getBoundingClientRect().top;
        animations.current.push(machine.animate([
          { transform: `translateY(${offset}px)` }, { transform: "translateY(0px)" },
        ], { duration: 350, easing: easeOut }));
      }
      frame = requestAnimationFrame(watch);
    }
    const armed = performance.now() + 800;
    skipArmed.current = armed;
    const skip = (event: Event) => {
      if (!event.isTrusted || performance.now() < armed || completed.current) return;
      finish();
    };
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.matches("input, textarea, select, [contenteditable=true]")) return;
      if ([" ", "Space"].includes(event.key) && event.target instanceof Element && event.target.closest("button, [role=button]")) return;
      if ([" ", "Space", "PageDown", "ArrowDown", "End"].includes(event.key)) finish();
    };
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      completed.current = true;
      cancelAnimationFrame(frame);
      animations.current.forEach((animation) => {
        animation.onfinish = null;
        try { animation.commitStyles(); } catch { /* Detached elements have no style to preserve. */ }
        animation.cancel();
      });
      animations.current = [];
      sheet.style.willChange = "auto";
      window.removeEventListener("wheel", skip); window.removeEventListener("touchmove", skip); window.removeEventListener("keydown", key);
      callback.current?.(false);
    };
  }, [printKey, duration, ready, present, complete, finish, origin]);

  return <div {...props} className={`printer receipt-printer-${layout} ${className}`} data-printing={printing}>
    <div ref={body} className="printer-body">
      <div className="printer-screen">
        <span className="printer-screen-side" aria-hidden="true" />
        <p className="printer-status">{printing ? "Mencetak…" : <><Check className="size-3.5" aria-hidden="true" /> Selesai</>}</p>
        <span className="printer-screen-side">{printing ? <Button variant="ghost" size="sm" className="printer-skip" onClick={finish}>Lewati cetak</Button> : null}</span>
      </div>
      <div ref={slot} className="printer-slot" aria-hidden="true" />
    </div>
    <div className="paper-window" role="region" aria-label="Struk tercetak" onPointerDownCapture={() => { if (performance.now() >= skipArmed.current) finish(); }} onClickCapture={(event) => {
      if (performance.now() < skipArmed.current) return;
      finish();
      if (!(event.target as Element).closest("button, a, input, textarea")) {
        paper.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
      }
    }}>
      <div className="printer-mouth" aria-hidden="true" />
      <div ref={paper} className="paper-sheet" style={{ opacity: ready ? 1 : 0 }}>
        <div className="thermal-paper">{children}</div>
      </div>
    </div>
    <p className="sr-only" role="status">{printing ? "Mencetak struk" : "Struk siap."}</p>
  </div>;
}
export function ReceiptPrinterDemo() {
  const [printKey, setPrintKey] = useState(0);
  const people = [
    { name: "Evan", item: "1/2 Nasi goreng", subtotal: 40000 },
    { name: "Dita", item: "1/2 Nasi goreng", subtotal: 40000 },
    { name: "Rio", item: "Sate ayam", subtotal: 50000 },
  ];
  const amount = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
  return (
    <div className="space-y-3">
      <ReceiptPrinter printKey={printKey}>
        <header className="thermal-header"><span className="thermal-mark" aria-hidden="true" /><h3>PATUNGAN</h3><p className="thermal-place">Makan malam</p><div className="thermal-divider thermal-divider-double" aria-hidden="true" /><div className="thermal-meta"><span>Tanggal</span><span>12 Okt 2026 · 19.30</span></div></header>
        {people.map((person) => (
          <section key={person.name} className="thermal-person">
            <h4>{person.name}</h4>
            <div className="thermal-column-labels"><span>Item</span><span>Qty</span><span>Jumlah</span></div>
            <div className="thermal-item"><span title={person.item}>{person.item.startsWith("1/2 ") ? <><span className="thermal-fraction">1/2 </span>{person.item.slice(4)}</> : person.item}</span><span className="thermal-qty">1</span><span>{amount(person.subtotal)}</span></div>
            <div className="thermal-divider thermal-divider-tight" aria-hidden="true" />
            <div className="thermal-breakdown">
              <div className="thermal-line thermal-secondary"><span>Subtotal</span><i /><span>{amount(person.subtotal)}</span></div>
              <div className="thermal-line thermal-secondary"><span>Service 5%</span><i /><span>{amount(person.subtotal * 0.05)}</span></div>
              <div className="thermal-line thermal-secondary"><span>PB1 10%</span><i /><span>{amount(person.subtotal * 0.1)}</span></div>
              <p className="thermal-note">Belum termasuk pajak — ditambahkan di atas harga menu</p>
            </div>
            <div className="thermal-line thermal-total"><span>Total</span><i /><span className="thermal-person-amount">{amount(person.subtotal * 1.15)}</span></div>
          </section>
        ))}
        <footer className="thermal-footer">
          <div className="thermal-divider" aria-hidden="true" />
          <div className="thermal-line thermal-grand-total"><span>Grand total</span><i /><span className="thermal-amount">{amount(149500)}</span></div>
          <div className="thermal-meta"><span>Dibayar oleh</span><span className="thermal-payer">Evan</span></div>
          <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
          <div className="thermal-meta"><span>Struk</span><span className="thermal-receipt-id">#DEMO-012</span></div>
          <p className="thermal-thanks">Terima kasih<br />Sampai makan berikutnya.</p>
        </footer>
      </ReceiptPrinter>
      <Button type="button" onClick={() => setPrintKey((key) => key + 1)} className="min-h-11 w-full text-[13px] text-[var(--primary)]">Cetak lagi</Button>
    </div>
  );
}
