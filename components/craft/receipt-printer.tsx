"use client";

import { useIsPresent, useReducedMotion } from "motion/react";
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
  const shadow = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const completed = useRef(false);
  const waitingSkip = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const pulseFrame = useRef(0);
  const reduced = useReducedMotion();
  const present = useIsPresent();
  const [printing, setPrinting] = useState(true);
  const callback = useRef(onPrintingChange);
  callback.current = onPrintingChange;

  const complete = useCallback((skipped = false) => {
    if (completed.current) return;
    completed.current = true;
    cancelAnimationFrame(pulseFrame.current);
    // Finish every compositor animation so ink, feed and shadow keep final values.
    animations.current.forEach((animation) => { try { animation.finish(); } catch { /* A detached animation may already be idle. */ } });
    if (paper.current) {
      paper.current.style.willChange = "auto";
      const heading = paper.current.querySelector<HTMLElement>("[data-step-heading]");
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active?.matches(".thermal-paper button, .thermal-paper a")) return;
        if (!skipped && active?.matches("button, a, input, textarea")) return;
        if (heading?.isConnected && !heading.closest("[inert]")) heading.focus({ preventScroll: true });
      });
      if (!reduced) animations.current.push(paper.current.animate([
        { transform: "translateY(0px) rotate(0deg)" },
        { transform: "translateY(0px) rotate(0.5deg)", offset: 0.35 },
        { transform: "translateY(0px) rotate(-0.25deg)", offset: 0.7 },
        { transform: "translateY(0px) rotate(0deg)" },
      ], { duration: skipped ? 200 : 520, easing: easeOut, fill: "forwards" }));
    }
    if (!reduced && "vibrate" in navigator) navigator.vibrate([8, 40, 12]);
    setPrinting(false);
    callback.current?.(false);
  }, [reduced]);
  const finish = useCallback(() => {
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
    const drop = shadow.current;
    if (!sheet || !head || !drop || !ready || !present) return;
    const machine = sheet.closest<HTMLElement>(".printer");
    if (machine) machine.style.transform = "none";
    head.style.transform = "none";
    completed.current = false;
    setPrinting(true);
    callback.current?.(true);
    const rows = [...sheet.querySelectorAll<HTMLElement>(".thermal-header > *, .thermal-line, .thermal-item, .thermal-note, [data-slot=accordion-trigger], .thermal-footer > p, .thermal-footer > a, .thermal-qr")];
    rows.forEach((row) => { row.style.opacity = "1"; });
    const height = sheet.offsetHeight + 6;
    const transform = (printed: number, lean = 0) => `perspective(900px) translateY(${-height + printed}px) rotateX(${lean}deg)`;
    sheet.style.willChange = reduced ? "auto" : "transform";
    sheet.style.transform = "translateY(0px)";
    if (waitingSkip.current) {
      waitingSkip.current = false;
      drop.style.opacity = "1";
      complete(true);
    } else if (reduced) {
      const fade = sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease", fill: "both" });
      const shade = drop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "both" });
      animations.current = [fade, shade];
      fade.onfinish = () => complete();
    } else {
      // Read geometry once. Row boundaries are quantized to a 3px stepper pitch.
      const top = sheet.getBoundingClientRect().top;
      const boundaries = rows.map((row) => Math.min(height, Math.ceil((row.getBoundingClientRect().bottom - top) / 3) * 3));
      const distinct = [...new Set([...boundaries, height])].sort((a, b) => a - b);
      const count = Math.min(18, distinct.length);
      const stops = Array.from({ length: count }, (_, index) => distinct[Math.ceil((index + 1) * distinct.length / count) - 1]);
      const repeat = duration <= 0.5;
      const hold = Math.max(40, Math.min(70, (1960 - count * 110) / count));
      const feed = Math.max(60, Math.min(110, (1960 - count * hold) / count));
      const feedDuration = repeat ? 450 : count * (feed + hold);
      const delay = repeat ? 0 : 240;
      const total = feedDuration + delay;
      const keys: Keyframe[] = [{ transform: transform(0), offset: 0, easing: "linear" }];
      const holds: number[] = [];
      if (!repeat) keys.push({ transform: transform(0), offset: delay / total, easing: easeOut });
      stops.forEach((printed, index) => {
        const burn = delay + index * (feed + hold) + feed;
        holds.push(burn);
        if (!repeat) {
          const lean = burn > total - 300 ? Math.max(0, (total - burn) / 300) * 4 : 4;
          keys.push({ transform: transform(printed, lean), offset: burn / total, easing: "linear" });
          keys.push({ transform: transform(printed, lean), offset: (burn + hold) / total, easing: easeOut });
        }
      });
      if (repeat) keys.push({ transform: transform(height), offset: 1 });
      else keys[keys.length - 1] = { transform: transform(height), offset: 1 };
      const feedAnimation = sheet.animate(keys, { duration: total, fill: "both", easing: repeat ? easeOut : "linear" });
      animations.current = [feedAnimation, drop.animate([{ opacity: 0 }, { opacity: 1 }], { delay, duration: feedDuration, fill: "both" })];
      if (!repeat) {
        animations.current.push(head.animate([{ transform: "translateX(0px)" }, { transform: "translateX(1.5px)" }, { transform: "translateX(-1px)" }, { transform: "translateX(0px)" }], { delay: 120, duration: 120, easing: "linear" }));
        rows.forEach((row, index) => {
          // The leading edge exits first; develop the row as it crosses the head.
          const step = stops.findIndex((stop) => stop >= height - boundaries[index]);
          animations.current.push(row.animate([{ opacity: 0.3 }, { opacity: 1 }], { delay: holds[Math.max(0, step)], duration: 160, easing: "ease-out", fill: "both" }));
        });
        holds.forEach((start, index) => {
          const amplitude = (1 - index / count) * (index % 2 ? -1 : 1);
          animations.current.push(head.animate([{ transform: `translateX(${amplitude}px)` }, { transform: `translateX(${-amplitude}px)` }, { transform: "translateX(0px)" }], { delay: start, duration: hold, easing: "linear" }));
        });
        // Haptics follow the compositor clock; there are no frame-by-frame React updates.
        let pulse = 0;
        const starts = holds.map((time) => time - feed).slice(0, 12);
        function haptics() {
          if (completed.current) return;
          const time = Number(feedAnimation.currentTime ?? 0);
          if (pulse < starts.length && time >= starts[pulse]) { navigator.vibrate?.(3); pulse++; }
          if (pulse < starts.length) pulseFrame.current = requestAnimationFrame(haptics);
        }
        if ("vibrate" in navigator) pulseFrame.current = requestAnimationFrame(haptics);
      }
      if (origin) {
        const offset = origin.top - head.getBoundingClientRect().top;
        // Preserve the persistent CTA-to-slot hand-off on a separate wrapper.
        const printer = sheet.closest<HTMLElement>(".printer");
        if (printer) animations.current.push(printer.animate([
          { transform: `translateY(${offset}px)` }, { transform: "translateY(0px)" },
        ], { duration: 350, easing: easeOut }));
      }
      feedAnimation.onfinish = () => complete();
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
      cancelAnimationFrame(pulseFrame.current);
      animations.current.forEach((animation) => {
        animation.onfinish = null;
        // Preserve the current visual position while the exiting section fades.
        try { animation.commitStyles(); } catch { /* Detached elements have no style to preserve. */ }
        animation.cancel();
      });
      animations.current = [];
      sheet.style.willChange = "auto";
      window.removeEventListener("wheel", skip); window.removeEventListener("touchmove", skip); window.removeEventListener("keydown", key);
      callback.current?.(false);
    };
  }, [printKey, duration, ready, present, reduced, complete, finish, origin]);

  return <div {...props} className={`printer receipt-printer-${layout} ${className}`} data-printing={printing}>
    <div ref={slot} className="printer-slot" aria-hidden="true" />
    <div className="printer-lip" aria-hidden="true" />
    <div className="paper-window" role="region" aria-label="Struk tercetak" onPointerDownCapture={finish} onClickCapture={(event) => {
      finish();
      if (!(event.target as Element).closest("button, a, input, textarea")) {
        paper.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
      }
    }}>
      <div ref={shadow} className="paper-shadow" aria-hidden="true" />
      <div ref={paper} className="thermal-paper" style={{ opacity: ready ? 1 : 0 }}>{children}</div>
    </div>
    {printing ? <Button variant="secondary" size="sm" className="printer-skip min-h-11" onClick={finish}>Lewati cetak</Button> : null}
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
        <header className="thermal-header"><h3>PATUNGAN</h3><p>Makan malam</p><p>12 Okt 2026 · 19.30</p><div className="thermal-divider thermal-divider-double" aria-hidden="true" /></header>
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
