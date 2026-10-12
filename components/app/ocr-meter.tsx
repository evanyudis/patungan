"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";

export function OcrMeter({ progress }: { progress: MotionValue<number> }) {
  const label = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const paint = (value: number) => {
      if (label.current) label.current.textContent = `${Math.round(value * 100)}%`;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, Math.min(1, value))})`;
    };
    paint(progress.get());
    const stop = progress.on("change", (value) => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        paint(value);
      });
    });
    return () => {
      stop();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [progress]);
  return (
    <div className="space-y-2" role="status">
      <p>Membaca bon… <span ref={label}>0%</span></p>
      <span className="block h-1 overflow-hidden rounded-full bg-muted">
        <span ref={bar} className="block h-full origin-left bg-primary" style={{ transform: "scaleX(0)" }} />
      </span>
    </div>
  );
}
