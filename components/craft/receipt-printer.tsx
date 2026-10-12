"use client";

import { Check } from "lucide-react";
import { animate, motion, useIsPresent, useMotionValue, useReducedMotion } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Button } from "@/components/ui/button";

const STEP = 12;

function feedPlan(distance: number, duration: number) {
  const hidden = -distance;
  const count = Math.max(1, Math.floor(Math.max(0, distance - 8) / STEP) || 1);
  const span = duration <= 0.5 ? Math.max(0.2, Math.min(0.5, duration)) : Math.min(4.6, Math.max(3, 2.15 + count * 0.02));
  const frames = [hidden];
  const times = [0];
  for (let index = 1; index <= count; index += 1) {
    const target = Math.max(hidden, Math.min(-8, hidden + index * STEP));
    const moveAt = (index - 0.38) / count;
    const holdAt = index / count;
    if (frames[frames.length - 1] !== target) {
      frames.push(target);
      times.push(moveAt);
    }
    frames.push(target);
    times.push(holdAt);
  }
  const shake = frames.map((_, index) => (index === frames.length - 1 ? 0 : (index % 2 === 0 ? -1 : 1)));
  return { frames, times, span, shake };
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
  const animations = useRef<Animation[]>([]);
  const stopFeed = useRef<(() => void) | null>(null);
  const y = useMotionValue(-4000);
  const jitter = useMotionValue(0);
  const completed = useRef(false);
  const rolled = useRef(false);
  const waitingSkip = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const reduced = useReducedMotion();
  const present = useIsPresent();
  const [printing, setPrinting] = useState(true);
  const callback = useRef(onPrintingChange);
  callback.current = onPrintingChange;

  const complete = useCallback((skipped = false) => {
    if (completed.current) return;
    completed.current = true;
    stopFeed.current?.();
    stopFeed.current = null;
    // Finish every compositor animation so the hand-off keeps its final value.
    animations.current.forEach((animation) => { try { animation.finish(); } catch { /* A detached animation may already be idle. */ } });
    if (!rolled.current) {
      rolled.current = true;
      window.dispatchEvent(new CustomEvent("patungan-grand-total", { detail: { roll: !skipped } }));
    }
    jitter.set(0);
    y.set(0);
    if (paper.current) {
      paper.current.style.willChange = "auto";
      const heading = paper.current.querySelector<HTMLElement>("[data-step-heading]");
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active?.matches(".thermal-paper button, .thermal-paper a")) return;
        if (!skipped && active?.matches("button, a, input, textarea")) return;
        if (heading?.isConnected && !heading.closest("[inert]")) heading.focus({ preventScroll: true });
      });
    }
    if (!skipped && !reduced && "vibrate" in navigator) navigator.vibrate(8);
    setPrinting(false);
    callback.current?.(false);
  }, [jitter, reduced, y]);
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
    if (!sheet || !head || !ready || !present) return;
    const machine = sheet.closest<HTMLElement>(".printer");
    if (machine) machine.style.transform = "none";
    completed.current = false;
    rolled.current = false;
    setPrinting(true);
    callback.current?.(true);
    sheet.style.willChange = reduced ? "auto" : "transform";
    const paperHeight = Math.max(sheet.offsetHeight, 1);
    const distance = paperHeight - 2;
    y.set(-distance);
    jitter.set(0);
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
    const unlisten = y.on("change", (value) => {
      if (rolled.current || completed.current) return;
      if (paperHeight + value >= line) {
        rolled.current = true;
        window.dispatchEvent(new CustomEvent("patungan-grand-total", { detail: { roll: true } }));
      }
    });
    if (waitingSkip.current || reduced) {
      waitingSkip.current = false;
      complete(true);
    } else {
      const { frames, times, span, shake } = feedPlan(distance, duration);
      const playback = animate(y, frames, { duration: span, ease: "linear", times });
      const buzz = animate(jitter, shake, { duration: span, ease: "linear", times });
      stopFeed.current = () => { playback.stop(); buzz.stop(); };
      void playback.then(() => {
        if (completed.current) return;
        jitter.set(0);
        const settle = animate(y, 0, { type: "spring", duration: 0.34, bounce: 0.1 });
        stopFeed.current = () => settle.stop();
        return settle.then(() => { if (!completed.current) complete(false); });
      });
      if (origin && machine) {
        const offset = origin.top - head.getBoundingClientRect().top;
        animations.current = [machine.animate([
          { transform: `translateY(${offset}px)` }, { transform: "translateY(0px)" },
        ], { duration: 350, easing: easeOut })];
      }
    }
    const skip = () => { if (!completed.current) finish(); };
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.matches("input, textarea, select, [contenteditable=true]")) return;
      if ([" ", "Space"].includes(event.key) && event.target instanceof Element && event.target.closest("button, [role=button]")) return;
      if ([" ", "Space", "PageDown", "ArrowDown", "End"].includes(event.key)) skip();
    };
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      completed.current = true;
      stopFeed.current?.();
      stopFeed.current = null;
      animations.current.forEach((animation) => {
        animation.onfinish = null;
        try { animation.commitStyles(); } catch { /* Detached elements have no style to preserve. */ }
        animation.cancel();
      });
      animations.current = [];
      unlisten();
      sheet.style.willChange = "auto";
      window.removeEventListener("wheel", skip); window.removeEventListener("touchmove", skip); window.removeEventListener("keydown", key);
      callback.current?.(false);
    };
  }, [printKey, duration, ready, present, reduced, complete, finish, origin, y, jitter]);

  return <div {...props} className={`printer receipt-printer-${layout} ${className}`} data-printing={printing}>
    <motion.div className="printer-body" style={{ x: jitter }}>
      <div className="printer-screen">
        <span className="printer-screen-side" aria-hidden="true" />
        <p className="printer-status">{printing ? "Mencetak…" : <><Check className="size-3.5" aria-hidden="true" /> Selesai</>}</p>
        <span className="printer-screen-side">{printing ? <Button variant="ghost" size="sm" className="printer-skip" onClick={finish}>Lewati cetak</Button> : null}</span>
      </div>
      <div ref={slot} className="printer-slot" aria-hidden="true" />
    </motion.div>
    <div className="paper-window" role="region" aria-label="Struk tercetak" onPointerDownCapture={finish} onClickCapture={(event) => {
      finish();
      if (!(event.target as Element).closest("button, a, input, textarea")) {
        paper.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
      }
    }}>
      <div className="printer-mouth" aria-hidden="true" />
      <motion.div ref={paper} className="paper-sheet" style={{ y, opacity: ready ? 1 : 0 }}>
        <div className="thermal-paper">{children}</div>
      </motion.div>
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
        <header className="thermal-header"><span className="thermal-mark" aria-hidden="true" /><h3>PATUNGAN</h3><p>Makan malam</p><p>12 Okt 2026 · 19.30</p><div className="thermal-divider thermal-divider-double" aria-hidden="true" /></header>
        {people.map((person) => (
          <section key={person.name} className="thermal-person">
            <h4>{person.name}</h4>
            <div className="thermal-column-labels"><span>ITEM</span><span>QTY</span><span>JUMLAH</span></div>
            <div className="thermal-item"><span title={person.item}>{person.item}</span><span>1</span><span>{amount(person.subtotal)}</span></div>
            <div className="thermal-breakdown">
              <div className="thermal-line"><span>SUBTOTAL</span><i /><span>{amount(person.subtotal)}</span></div>
              <div className="thermal-line"><span>SERVICE 5%</span><i /><span>{amount(person.subtotal * 0.05)}</span></div>
              <div className="thermal-line"><span>PB1 10%</span><i /><span>{amount(person.subtotal * 0.1)}</span></div>
              <p className="thermal-note">BELUM TERMASUK PAJAK — DITAMBAHKAN DI ATAS HARGA MENU</p>
            </div>
            <div className="thermal-line thermal-total"><span>TOTAL</span><i /><span>{amount(person.subtotal * 1.15)}</span></div>
            <div className="thermal-divider" aria-hidden="true" />
          </section>
        ))}
        <footer className="thermal-footer">
          <div className="thermal-line thermal-total"><span>GRAND TOTAL</span><i /><span>{amount(149500)}</span></div>
          <div className="thermal-line"><span>DIBAYAR OLEH</span><i /><span>EVAN</span></div>
          <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
          <p className="thermal-receipt-id">#DEMO-012</p>
          <p className="thermal-thanks">TERIMA KASIH<br />SAMPAI MAKAN BERIKUTNYA.</p>
        </footer>
      </ReceiptPrinter>
      <Button type="button" onClick={() => setPrintKey((key) => key + 1)} className="min-h-11 w-full text-[13px] text-[var(--primary)]">Cetak lagi</Button>
    </div>
  );
}
