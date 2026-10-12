"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";

type ReceiptPrinterProps = ComponentProps<"div"> & { printKey?: number; duration?: number };

export function ReceiptPrinter({ children, printKey = 0, duration = 1.5, className = "", ...props }: ReceiptPrinterProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const animation = useRef<ReturnType<typeof animate> | null>(null);
  const progress = useMotionValue(0);
  const height = useMotionValue(0);
  const opacity = useTransform(height, (measured) => measured > 0 ? 1 : 0);
  const feed = useTransform(() => -(1 - progress.get()) * height.get());
  const counterFeed = useTransform(() => (1 - progress.get()) * height.get() + progress.get() * 18);
  const reduceMotion = useReducedMotion();
  const [printing, setPrinting] = useState(true);

  useLayoutEffect(() => {
    const element = paper.current;
    if (!element) return;
    const measure = () => height.set(element.offsetHeight + 18);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [height]);

  useEffect(() => {
    viewport.current?.scrollTo({ top: 0, behavior: "instant" });
    if (reduceMotion) {
      progress.set(1);
      setPrinting(false);
      return;
    }
    progress.set(0);
    setPrinting(true);
    // Two opposing transforms feed a clipping window without animating its height.
    const frames = [0, ...Array.from({ length: 24 }, (_, index) => [(index + 1) / 24, (index + 1) / 24]).flat()];
    const times = [0, ...Array.from({ length: 24 }, (_, index) => [(index + 0.92) / 24, (index + 1) / 24]).flat()];
    const controls = animate(progress, frames, { duration: Math.min(2, Math.max(0.3, duration)), ease: "linear", times });
    animation.current = controls;
    let active = true;
    controls.then(() => { if (active) setPrinting(false); });
    return () => { active = false; controls.stop(); };
  }, [printKey, duration, reduceMotion, progress]);

  function finish() {
    animation.current?.stop();
    progress.set(1);
    setPrinting(false);
  }

  return (
    <div {...props} className={`receipt-printer ${className}`} data-printing={printing}>
      <div className="printer-slot" aria-hidden="true"><span /></div>
      <div ref={viewport} className="printer-viewport" role="region" aria-label="Struk tercetak" tabIndex={0} onPointerDownCapture={finish} onFocusCapture={finish} onScroll={() => { if (printing) finish(); }}>
        <motion.div className="printer-feed-mask" style={{ y: feed, opacity }}>
          <motion.div ref={paper} className="thermal-paper" style={{ y: counterFeed }}>
            {children}
          </motion.div>
        </motion.div>
      </div>
      {printing ? <button type="button" className="printer-skip" onClick={() => { finish(); viewport.current?.focus({ preventScroll: true }); }}>Lewati cetak</button> : null}
      <p className="sr-only" role="status">{printing ? "Mencetak struk" : "Struk siap. Geser untuk melihat rincian."}</p>
    </div>
  );
}

export function ReceiptPrinterDemo() {
  const [printKey, setPrintKey] = useState(0);
  return (
    <div className="space-y-3">
      <ReceiptPrinter printKey={printKey}>
        <header className="thermal-header"><h3>PATUNGAN</h3><p>Makan malam</p><p>12 Okt 2026 · 19.30</p><p>#DEMO-012</p></header>
        {[{ name: "Evan", item: "½ Nasi goreng", total: "Rp46.000" }, { name: "Dita", item: "½ Nasi goreng", total: "Rp46.000" }, { name: "Rio", item: "Sate ayam", total: "Rp57.500" }].map((person) => (
          <section key={person.name} className="thermal-person">
            <h4>{person.name}</h4>
            <div className="thermal-line"><span>{person.item}</span><i /><span>{person.total}</span></div>
            <div className="thermal-line"><span>Service 5%</span><i /><span>Termasuk</span></div>
            <p className="thermal-note">Sudah termasuk pajak</p>
            <div className="thermal-line thermal-total"><span>Total</span><i /><span>{person.total}</span></div>
          </section>
        ))}
        <footer className="thermal-footer"><div className="thermal-line thermal-total"><span>Grand total</span><i /><span>Rp149.500</span></div><p>Dibayar oleh Evan</p><p>Terima kasih. Sampai makan berikutnya.</p></footer>
      </ReceiptPrinter>
      <button type="button" onClick={() => setPrintKey((key) => key + 1)} className="min-h-11 w-full text-sm font-normal text-[var(--accent)]">Cetak lagi</button>
    </div>
  );
}
