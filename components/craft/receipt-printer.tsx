"use client";

import { useReducedMotion } from "motion/react";
import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps } from "react";

type ReceiptPrinterProps = ComponentProps<"div"> & { printKey?: number; duration?: number };

export function ReceiptPrinter({ children, printKey = 0, duration = 1.5, className = "", ...props }: ReceiptPrinterProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const mask = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const completed = useRef(false);
  const reduceMotion = useReducedMotion();
  const [printing, setPrinting] = useState(true);

  const finish = useCallback(() => {
    completed.current = true;
    animations.current.forEach((animation) => animation.cancel());
    animations.current = [];
    if (mask.current) {
      mask.current.style.transform = "translateY(0px)";
      mask.current.style.opacity = "1";
    }
    if (paper.current) paper.current.style.transform = "translateY(18px)";
    setPrinting(false);
  }, []);

  useLayoutEffect(() => {
    const outer = mask.current;
    const inner = paper.current;
    if (!outer || !inner) return;
    viewport.current?.scrollTo({ top: 0, behavior: "instant" });
    completed.current = false;
    setPrinting(!reduceMotion);
    const milliseconds = Math.min(2, Math.max(1.2, duration)) * 1000;

    function feed() {
      if (!outer || !inner) return;
      const elapsed = animations.current[0]?.currentTime ?? 0;
      animations.current.forEach((animation) => animation.cancel());
      animations.current = [];
      outer.style.opacity = "1";
      if (completed.current || reduceMotion) {
        outer.style.transform = "translateY(0px)";
        inner.style.transform = "translateY(18px)";
        return;
      }
      const height = inner.offsetHeight + 18;
      // Two counter-translated layers feed the paper through a clipping window.
      // WAAPI keeps these transforms off the React/main-thread animation loop.
      const stops = [{ progress: 0, offset: 0 }, ...Array.from({ length: 24 }, (_, index) => [
        { progress: (index + 1) / 24, offset: (index + 0.85) / 24 },
        { progress: (index + 1) / 24, offset: (index + 1) / 24 },
      ]).flat()];
      const timing: KeyframeAnimationOptions = { duration: milliseconds, easing: "linear", fill: "both" };
      const reveal = outer.animate(stops.map(({ progress, offset }) => ({ transform: `translateY(${-(1 - progress) * height}px)`, offset })), timing);
      const counter = inner.animate(stops.map(({ progress, offset }) => ({ transform: `translateY(${(1 - progress) * height + progress * 18}px)`, offset })), timing);
      // Font/content measurement changes keep the current point in the feed.
      reveal.currentTime = elapsed;
      counter.currentTime = elapsed;
      reveal.onfinish = finish;
      animations.current = [reveal, counter];
    }

    feed();
    if (reduceMotion) {
      completed.current = true;
      const fade = outer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "ease-out" });
      animations.current = [fade];
    }
    const observer = new ResizeObserver(() => { if (!completed.current) feed(); });
    observer.observe(inner);
    return () => {
      observer.disconnect();
      animations.current.forEach((animation) => animation.cancel());
      animations.current = [];
    };
  }, [printKey, duration, reduceMotion, finish]);

  return (
    <div {...props} className={`receipt-printer ${className}`} data-printing={printing}>
      <div className="printer-slot" aria-hidden="true"><span /></div>
      <div ref={viewport} className="printer-viewport" role="region" aria-label="Struk tercetak" tabIndex={0} onPointerDownCapture={finish} onFocusCapture={finish} onScroll={() => { if (printing) finish(); }}>
        <div ref={mask} className="printer-feed-mask" style={{ opacity: 0 }}>
          <div ref={paper} className="thermal-paper">{children}</div>
        </div>
      </div>
      {printing ? <button type="button" className="printer-skip" onClick={() => { finish(); viewport.current?.focus({ preventScroll: true }); }}>Lewati cetak</button> : null}
      <p className="sr-only" role="status">{printing ? "Mencetak struk" : "Struk siap. Geser untuk melihat rincian."}</p>
    </div>
  );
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
          <div className="thermal-line"><span>PEMBULATAN</span><i /><span>+{amount(0)}</span></div>
          <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
          <p className="thermal-receipt-id">#DEMO-012</p>
          <p className="thermal-thanks">TERIMA KASIH<br />SAMPAI MAKAN BERIKUTNYA.</p>
        </footer>
      </ReceiptPrinter>
      <button type="button" onClick={() => setPrintKey((key) => key + 1)} className="min-h-11 w-full text-[13px] text-action text-[var(--accent)]">Cetak lagi</button>
    </div>
  );
}
