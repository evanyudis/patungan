"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { useId, useState } from "react";

type Person = { id: string; name: string };
const demoPeople = [{ id: "evan", name: "Evan" }, { id: "dita", name: "Dita" }, { id: "rio", name: "Rio" }];

export function AssigningChipsDemo() {
  return (
    <div className="grid min-h-80 content-start gap-4 rounded-[16px] bg-[var(--paper)] p-5">
      <p className="text-sm font-normal">Sate ayam · Rp94.000</p>
      <AssigningChips people={demoPeople} defaultValue={["evan"]} />
    </div>
  );
}

export function AssigningChips({ people = demoPeople, value, defaultValue = [], onChange, layoutIdPrefix }: {
  people?: Person[];
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  layoutIdPrefix?: string;
}) {
  const [internal, setInternal] = useState(defaultValue);
  const assigned = value ?? internal;
  const reduceMotion = useReducedMotion();
  const id = useId();

  function toggle(personId: string) {
    const next = assigned.includes(personId) ? assigned.filter((entry) => entry !== personId) : [...assigned, personId];
    if (value === undefined) setInternal(next);
    onChange?.(next);
  }

  function chip(person: Person, selected: boolean) {
    return (
      <motion.div key={person.id} className="inline-flex max-w-full"
        layout={reduceMotion ? false : "position"}
        layoutId={reduceMotion ? undefined : layoutIdPrefix ? `${layoutIdPrefix}${person.id}` : `${id}-${person.id}`}
        transition={{ type: "spring", duration: reduceMotion ? 0 : 0.35, bounce: 0 }}>
        <button type="button" aria-pressed={selected} onClick={() => toggle(person.id)}
          className={`assignment-chip chip inline-flex max-w-full min-h-11 min-w-11 items-center gap-2 rounded-full px-3 text-sm font-normal ${selected ? "is-selected" : ""}`}>
          {selected ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
          <span className="truncate">{person.name}</span>
        </button>
      </motion.div>
    );
  }

  const content = (
      <div className="space-y-3">
        <div className="flex min-h-14 flex-wrap items-center gap-2 rounded-xl bg-[var(--fill)] p-2" aria-label="Orang untuk pesanan ini">
          {people.filter((person) => assigned.includes(person.id)).map((person) => chip(person, true))}
          {!assigned.length ? <span className="px-1 text-sm text-[var(--muted)]">Pilih nama di bawah</span> : null}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Tambah ke pesanan">
          {people.filter((person) => !assigned.includes(person.id)).map((person) => chip(person, false))}
        </div>
      </div>
  );
  return layoutIdPrefix ? content : <LayoutGroup id={id}>{content}</LayoutGroup>;
}
