"use client";

import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

const amounts = [42000, 57500, 91333, 128000];

export function RollingNumberDemo() {
  const [index, setIndex] = useState(0);
  const value = amounts[index];

  return (
    <div className="grid min-h-72 place-items-center rounded-[16px] bg-[var(--background)] p-6">
      <div className="text-center">
        <p className="mb-3 text-sm text-[var(--muted-foreground)]">Bayar per orang</p>
        <RollingNumber value={value} />
        <Button
          type="button"
          onClick={() => setIndex((current) => (current + 1) % amounts.length)}
          className="mt-6 min-h-11 rounded-full bg-[var(--foreground)] px-4 text-sm font-normal text-[var(--background)] motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
        >
          Hitung ulang
        </Button>
      </div>
    </div>
  );
}

export function RollingNumber({ value, className = "text-4xl md:text-5xl", duration = 0.28, label }: { value: number; className?: string; duration?: number; label?: string }) {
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
  const motionDuration = reduceMotion || duration === 0 ? 0 : duration;

  return (
    <span role="img" className={`rolling-number flex justify-center font-semibold leading-none ${className}`} aria-label={label ?? text}>
      {text.split("").map((char, position) => {
        const digit = /^\d$/.test(char);
        return (
          <span key={text.length - position} aria-hidden="true" className="rolling-char relative inline-block h-[1em] overflow-hidden" style={{ width: digit ? "0.64em" : char === "." ? "0.28em" : undefined }}>
            {digit ? (
              <motion.span
                initial={false}
                animate={motionDuration === 0 ? undefined : { transform: `translateY(${-Number(char)}em)` }}
                style={motionDuration === 0 ? { transform: `translateY(${-Number(char)}em)` } : undefined}
                transition={{ type: "spring", duration: motionDuration, bounce: 0 }}
                className="flex flex-col"
              >
                {Array.from({ length: 10 }, (_, number) => <span key={number} className="block h-[1em] shrink-0 text-center">{number}</span>)}
              </motion.span>
            ) : char}
          </span>
        );
      })}
    </span>
  );
}
