"use client";

import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";

const amounts = [42000, 57500, 91333, 128000];

export function RollingNumberDemo() {
  const [index, setIndex] = useState(0);
  const value = amounts[index];

  return (
    <div className="grid min-h-72 place-items-center rounded-[1.75rem] bg-[var(--paper-soft)] p-6 shadow-[var(--surface-shadow)]">
      <div className="text-center">
        <p className="mb-3 text-sm text-[var(--muted)]">Bayar per orang</p>
        <RollingNumber value={value} />
        <button
          type="button"
          onClick={() => setIndex((current) => (current + 1) % amounts.length)}
          className="mt-6 min-h-11 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
        >
          Hitung ulang
        </button>
      </div>
    </div>
  );
}

export function RollingNumber({ value, className = "text-4xl md:text-5xl" }: { value: number; className?: string }) {
  const reduceMotion = useReducedMotion();
  const text = useMemo(
    () =>
      new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
      }).format(value),
    [value],
  );

  return (
    <div className={`font-monoish flex justify-center font-semibold leading-none ${className}`} aria-label={text}>
      {text.split("").map((char, position) => (
        <span key={`${position}-${char}`} className="relative inline-block h-[1em] min-w-[0.58em] overflow-hidden">
          <motion.span
            aria-hidden="true"
            initial={reduceMotion ? false : { transform: "translateY(90%)", opacity: 0 }}
            animate={{ transform: "translateY(0%)", opacity: 1 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-x-0 top-0"
          >
            {char}
          </motion.span>
        </span>
      ))}
    </div>
  );
}
