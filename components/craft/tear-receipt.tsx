"use client";

import { RotateCcw } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { type ReactNode, useState } from "react";

function pulse(ms = 18) {
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

export function TearReceipt({
  title = "Patungan malam ini",
  total = "Rp128.000",
  torn: controlledTorn,
  onTornChange,
  children,
}: {
  title?: string;
  total?: ReactNode;
  torn?: boolean;
  onTornChange?: (torn: boolean) => void;
  children?: ReactNode;
}) {
  const [localTorn, setLocalTorn] = useState(false);
  const torn = controlledTorn ?? localTorn;
  const reduceMotion = useReducedMotion();
  const y = useMotionValue(0);
  const rotate = useTransform(y, [0, 130], [0, 5]);
  const setTorn = (next: boolean) => {
    setLocalTorn(next);
    onTornChange?.(next);
    if (!next) y.set(0);
  };

  return (
    <div className="grid min-h-96 place-items-center rounded-[1.75rem] bg-[var(--paper-soft)] p-5 shadow-[var(--surface-shadow)]">
      <div className="w-full max-w-sm">
        <motion.div
          animate={torn && !reduceMotion ? { transform: "translateY(2px) rotate(-0.35deg)" } : { transform: "translateY(0) rotate(0deg)" }}
          transition={{ type: "spring", duration: 0.42, bounce: 0 }}
          className="rounded-t-[1.4rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-[var(--muted)]">{title}</p>
              <div className="font-monoish mt-2 text-3xl font-semibold">{total}</div>
            </div>
            <button
              type="button"
              aria-label="Reset struk"
              onClick={() => setTorn(false)}
              className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--muted)] active:scale-[0.96] motion-safe:transition-transform"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
        <motion.div
          drag={reduceMotion || torn ? false : "y"}
          dragConstraints={{ top: 0, bottom: 150 }}
          dragElastic={0.18}
          style={{ y, rotate }}
          onDragEnd={(_, info) => {
            const shouldTear = info.offset.y > 86 || info.velocity.y > 420;
            if (shouldTear) pulse(24);
            setTorn(shouldTear);
            if (!shouldTear) y.set(0);
          }}
          animate={torn ? { transform: reduceMotion ? "translateY(0)" : "translateY(220px) rotate(14deg)", opacity: reduceMotion ? 0 : 0 } : { opacity: 1 }}
          transition={{ type: "spring", duration: 0.5, bounce: 0 }}
          className="receipt-edge drag-y cursor-grab rounded-b-[1.4rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)] active:cursor-grabbing"
        >
          <div className="border-t border-dashed border-[var(--line-strong)] pt-4">{children ?? <DemoStub />}</div>
        </motion.div>
        <button
          type="button"
          onClick={() => setTorn(!torn)}
          className="mt-3 min-h-11 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform"
        >
          {torn ? "Reset struk" : "Sobek struk"}
        </button>
      </div>
    </div>
  );
}

function DemoStub() {
  return (
    <>
      <div className="flex justify-between text-sm">
        <span>Dita</span>
        <span className="font-monoish">Rp57.500</span>
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span>Rio</span>
        <span className="font-monoish">Rp70.500</span>
      </div>
      <p className="mt-4 text-xs text-[var(--muted)]">Tarik ke bawah sampai sobek.</p>
    </>
  );
}
