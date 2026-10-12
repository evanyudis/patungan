"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

export function PaidButtonDemo() {
  const [paid, setPaid] = useState(false);

  return (
    <div className="grid min-h-72 place-items-center rounded-[16px] bg-[var(--paper-raised)] p-6 shadow-[var(--surface-shadow)]">
      <PaidButton paid={paid} onChange={setPaid} />
    </div>
  );
}

export function PaidButton({ paid, onChange, vibrate = true }: { paid: boolean; onChange: (paid: boolean) => void; vibrate?: boolean }) {
  const reduceMotion = useReducedMotion();

  function toggle() {
    const next = !paid;
    onChange(next);
    if (vibrate && next && "vibrate" in navigator) navigator.vibrate?.(18);
  }

  return (
    <button
      type="button"
      aria-pressed={paid}
      onClick={toggle}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--ink)] px-5 text-sm font-medium text-[var(--paper)] shadow-[var(--surface-shadow)] active:scale-[0.96] motion-safe:transition-[transform,background-color] motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
    >
      <span className="grid size-5 place-items-center rounded-full bg-[var(--paper)] text-[var(--ink)]">
        <motion.svg
          viewBox="0 0 16 16"
          className="size-3.5"
          aria-hidden="true"
          initial={false}
          animate={{ opacity: paid ? 1 : 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.12 }}
        >
          <motion.path
            d="M3.2 8.4 6.4 11.4 12.8 4.6"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.2"
            initial={false}
            animate={{ pathLength: paid || reduceMotion ? 1 : 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.32, 0.72, 0, 1] }}
          />
        </motion.svg>
      </span>
      {paid ? "Lunas" : "Tandai lunas"}
    </button>
  );
}
