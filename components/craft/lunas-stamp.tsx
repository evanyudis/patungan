"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ComponentProps } from "react";

type LunasStampProps = Omit<ComponentProps<"button">, "onChange"> & {
  paid?: boolean;
  defaultPaid?: boolean;
  onChange?: (paid: boolean) => void;
};

export function LunasStamp({ paid: controlled, defaultPaid = false, onChange, className = "", type = "button", ...props }: LunasStampProps) {
  const [internal, setInternal] = useState(defaultPaid);
  const paid = controlled ?? internal;
  const reduceMotion = useReducedMotion();
  return (
    <button {...props} type={type} aria-pressed={paid} className={`lunas-stamp-button ${className}`} onClick={(event) => {
      props.onClick?.(event);
      if (event.defaultPrevented) return;
      if (controlled === undefined) setInternal(!paid);
      onChange?.(!paid);
      navigator.vibrate?.(paid ? 12 : 20);
    }}>
      <AnimatePresence initial={false} mode="popLayout">
        {paid ? (
          <motion.span key="paid" className="lunas-stamp" initial={reduceMotion ? false : { opacity: 0, scale: 1.12, y: -5, rotate: -12 }} animate={{ opacity: 0.72, scale: 1, y: 0, rotate: -6 }} exit={{ opacity: 0 }} transition={{ type: "spring", duration: reduceMotion ? 0 : 0.28, bounce: 0.15 }}>LUNAS</motion.span>
        ) : <span key="unpaid" className="lunas-unpaid">Tandai lunas</span>}
      </AnimatePresence>
    </button>
  );
}

export function LunasStampDemo() {
  return <div className="grid min-h-64 place-items-center"><LunasStamp /></div>;
}
