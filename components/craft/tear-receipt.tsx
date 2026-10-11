"use client";

import { RotateCcw } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useState } from "react";

export function TearReceipt() {
  const [torn, setTorn] = useState(false);
  const reduceMotion = useReducedMotion();
  const y = useMotionValue(0);
  const rotate = useTransform(y, [0, 130], [0, 5]);

  return (
    <div className="grid min-h-96 place-items-center rounded-[1.75rem] bg-[var(--paper-soft)] p-5 shadow-[var(--surface-shadow)]">
      <div className="w-full max-w-sm">
        <div className="rounded-t-[1.4rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-[var(--muted)]">Patungan malam ini</p>
              <p className="font-monoish mt-2 text-3xl font-semibold">Rp128.000</p>
            </div>
            <button
              type="button"
              aria-label="Reset struk"
              onClick={() => {
                setTorn(false);
                y.set(0);
              }}
              className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--muted)] active:scale-[0.96] motion-safe:transition-transform"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <motion.div
          drag={reduceMotion || torn ? false : "y"}
          dragConstraints={{ top: 0, bottom: 150 }}
          dragElastic={0.18}
          style={{ y, rotate }}
          onDragEnd={(_, info) => {
            const shouldTear = info.offset.y > 86 || info.velocity.y > 420;
            setTorn(shouldTear);
            if (!shouldTear) y.set(0);
          }}
          animate={torn ? { transform: reduceMotion ? "translateY(0)" : "translateY(132px) rotate(7deg)", opacity: 0.42 } : undefined}
          transition={{ type: "spring", duration: 0.5, bounce: 0 }}
          className="receipt-edge cursor-grab rounded-b-[1.4rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)] active:cursor-grabbing"
        >
          <div className="border-t border-dashed border-[var(--line-strong)] pt-4">
            <div className="flex justify-between text-sm">
              <span>Dita</span>
              <span className="font-monoish">Rp57.500</span>
            </div>
            <div className="mt-2 flex justify-between text-sm">
              <span>Rio</span>
              <span className="font-monoish">Rp70.500</span>
            </div>
            <p className="mt-4 text-xs text-[var(--muted)]">Tarik ke bawah sampai sobek.</p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
