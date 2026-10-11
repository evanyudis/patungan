"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

const names = ["Evan", "Dita", "Rio"];

export function AssigningChips() {
  const [assigned, setAssigned] = useState<string[]>(["Evan"]);
  const reduceMotion = useReducedMotion();

  function toggle(name: string) {
    setAssigned((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  return (
    <div className="grid min-h-80 gap-4 rounded-[1.75rem] bg-[var(--paper-soft)] p-5 shadow-[var(--surface-shadow)]">
      <div className="rounded-[1.25rem] bg-[var(--paper)] p-4 shadow-[var(--surface-shadow)]">
        <p className="text-sm font-medium">Sate ayam</p>
        <p className="font-monoish mt-1 text-xl font-semibold">Rp94.000</p>
        <div className="mt-4 flex min-h-11 flex-wrap gap-2">
          {assigned.map((name) => (
            <motion.span
              layoutId={reduceMotion ? undefined : `chip-${name}`}
              key={name}
              className="chip inline-flex min-h-11 items-center rounded-full bg-[var(--mint)] px-3 text-sm font-medium text-[var(--ink)]"
              transition={{ type: "spring", duration: 0.42, bounce: 0 }}
            >
              {name}
            </motion.span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap content-end gap-2">
        {names.map((name) => (
          <button
            type="button"
            key={name}
            onClick={() => toggle(name)}
            aria-pressed={assigned.includes(name)}
            className="min-h-11 rounded-full bg-[var(--paper)] px-4 text-sm font-medium text-[var(--ink)] shadow-[var(--surface-shadow)] active:scale-[0.96] motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
          >
            {!assigned.includes(name) ? (
              <motion.span layoutId={reduceMotion ? undefined : `chip-${name}`}>{name}</motion.span>
            ) : (
              name
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
