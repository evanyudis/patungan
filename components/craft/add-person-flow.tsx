"use client";

import { Undo2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

const starter = ["Evan", "Dita"];
const queue = ["Rio", "Naya", "Ayu"];

function pulse(ms = 18) {
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

export function AddPersonFlow() {
  const [people, setPeople] = useState(starter);
  const [deleted, setDeleted] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  function addPerson() {
    const next = queue.find((name) => !people.includes(name)) ?? `Teman ${people.length + 1}`;
    setPeople((current) => [...current, next]);
  }

  function removePerson(name: string) {
    pulse();
    setPeople((current) => current.filter((person) => person !== name));
    setDeleted(name);
  }

  function undo() {
    if (!deleted) return;
    setPeople((current) => [...current, deleted]);
    setDeleted(null);
  }

  useEffect(() => {
    if (!deleted) return;
    const timeout = window.setTimeout(() => setDeleted(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [deleted]);

  return (
    <div className="relative grid min-h-80 content-start gap-4 overflow-hidden rounded-[1.75rem] bg-[var(--paper-soft)] p-5 shadow-[var(--surface-shadow)]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">Siapa aja?</p>
        <button
          type="button"
          onClick={addPerson}
          className="min-h-11 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform"
        >
          Tambah
        </button>
      </div>
      <div className="grid gap-2">
        <AnimatePresence initial={false}>
          {people.map((name) => (
            <motion.div
              key={name}
              initial={reduceMotion ? false : { opacity: 0, height: 0, transform: "translateY(-8px)" }}
              animate={{ opacity: 1, transform: "translateY(0)", height: "auto" }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, transform: "translateX(40px)" }}
              transition={{ type: "spring", duration: 0.38, bounce: 0 }}
              drag={reduceMotion ? false : "x"}
              dragConstraints={{ left: 0, right: 96 }}
              onDragEnd={(_, info) => {
                if (info.offset.x > 72) removePerson(name);
              }}
              className="drag-x flex min-h-14 items-center justify-between rounded-[1rem] bg-[var(--paper)] px-4 shadow-[var(--surface-shadow)]"
            >
              <span className="font-medium">{name}</span>
              <button
                type="button"
                aria-label={`Hapus ${name}`}
                onClick={() => removePerson(name)}
                className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--muted)] active:scale-[0.96] motion-safe:transition-transform"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {deleted ? (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, transform: "translateY(12px)" }}
            animate={{ opacity: 1, transform: "translateY(0)" }}
            exit={{ opacity: 0 }}
            className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 rounded-full bg-[var(--ink)] py-2 pl-4 pr-2 text-sm text-[var(--paper)] shadow-[var(--surface-shadow)]"
          >
            <span>{deleted} dihapus</span>
            <button type="button" onClick={undo} className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-medium">
              <Undo2 className="size-4" aria-hidden="true" />
              Undo
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
