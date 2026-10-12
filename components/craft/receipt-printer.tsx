"use client";

import { animate, motion, useIsPresent, useMotionValue, useReducedMotion } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Button } from "@/components/ui/button";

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
  const y = useMotionValue("calc(-100% + 2px)");
  const completed = useRef(false);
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
    y.set("0px");
    window.dispatchEvent(new CustomEvent("patungan-grand-total", { detail: { roll: !skipped } }));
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
  }, [reduced, y]);
  const finish = useCallback(() => {
    if (!readyRef.current) {
      waitingSkip.current = true;
      setPrinting(false);
      callback.current?.(false);
      return;
    }
    y.set("0px");
    complete(true);
  }, [complete, y]);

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
    setPrinting(true);
    callback.current?.(true);
    sheet.style.willChange = reduced ? "auto" : "transform";
    const hidden = -(Math.max(sheet.offsetHeight, 1) - 2);
    y.set(`${hidden}px`);
    if (waitingSkip.current || reduced) {
      waitingSkip.current = false;
      y.set("0px");
      complete(true);
    } else {
      const cap = Math.min(1.6, Math.max(0.2, duration));
      const settle = cap <= 0.5 ? 0.1 : 0.28;
      const feedTime = Math.max(0.16, cap - settle);
      const ratios = [1, 0.91, 0.91, 0.8, 0.8, 0.68, 0.68, 0.54, 0.54, 0.4, 0.4, 0.26, 0.26, 0.14, 0.14, 0.04, 0.04];
      const times = [0, 0.08, 0.11, 0.19, 0.22, 0.3, 0.33, 0.41, 0.44, 0.52, 0.55, 0.63, 0.66, 0.74, 0.77, 0.9, 1];
      const frames = ratios.map((ratio) => `${Math.round(hidden * ratio)}px`);
      let playback = animate(y, frames, { duration: feedTime, ease: "linear", times });
      stopFeed.current = () => playback.stop();
      void playback.then(() => {
        if (completed.current) return;
        playback = animate(y, "0px", { type: "spring", duration: settle, bounce: 0.12 });
        stopFeed.current = () => playback.stop();
        return playback.then(() => { if (!completed.current) complete(false); });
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
      sheet.style.willChange = "auto";
      window.removeEventListener("wheel", skip); window.removeEventListener("touchmove", skip); window.removeEventListener("keydown", key);
      callback.current?.(false);
    };
  }, [printKey, duration, ready, present, reduced, complete, finish, origin, y]);

  return <div {...props} className={`printer receipt-printer-${layout} ${className}`} data-printing={printing}>
    <div className="printer-body">
      <div className="printer-screen">
        <span className="printer-screen-side" aria-hidden="true" />
        <p className="printer-status">{printing ? "Mencetak…" : "Selesai"}</p>
        <span className="printer-screen-side">{printing ? <Button variant="ghost" size="sm" className="printer-skip" onClick={finish}>Lewati cetak</Button> : null}</span>
      </div>
      <div ref={slot} className="printer-slot" aria-hidden="true" />
    </div>
    <div className="paper-window" role="region" aria-label="Struk tercetak" onPointerDownCapture={finish} onClickCapture={(event) => {
      finish();
      if (!(event.target as Element).closest("button, a, input, textarea")) {
        paper.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
      }
    }}>
      <motion.div ref={paper} className="paper-sheet" style={{ y, opacity: ready ? 1 : 0 }}>
        <div className="printer-mouth" aria-hidden="true" />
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
