"use client";

import { Check, Undo2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

type Person = { id: string; name: string };
const starter = [{ id: "evan", name: "Evan" }, { id: "dita", name: "Dita" }];

export function PersonChips({ people, payerId, onPayerChange, onRemove }: {
  people: Person[];
  payerId?: string;
  onPayerChange?: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="flex flex-wrap gap-2">
      <AnimatePresence initial={false} mode="popLayout">
        {people.map((person) => (
          <motion.div
            key={person.id}
            layout={reduceMotion ? false : "position"}
            initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }}
            transition={{ type: "spring", duration: reduceMotion ? 0 : 0.28, bounce: 0 }}
            drag="x"
            dragSnapToOrigin
            dragConstraints={{ left: 0, right: 96 }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 72 || (info.offset.x > 20 && info.velocity.x > 500)) onRemove(person.id);
            }}
            className={`drag-x chip flex max-w-full items-center rounded-full pl-3 ${payerId === person.id ? "bg-[var(--accent-soft)]" : "bg-[var(--fill)]"}`}
          >
            <button type="button" disabled={!onPayerChange} aria-pressed={payerId === person.id} onClick={() => onPayerChange?.(person.id)} className="flex min-h-11 min-w-0 items-center gap-2 text-left text-base font-medium">
              {payerId === person.id ? <Check className="size-4" aria-hidden="true" /> : null}
              <span className="truncate">{person.name}</span>
            </button>
            <button type="button" aria-label={`Hapus ${person.name}`} onClick={() => onRemove(person.id)} className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--muted)] active:scale-[0.96]">
              <X className="size-4" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function AddPersonFlow() {
  const [people, setPeople] = useState(starter);
  const [deleted, setDeleted] = useState<{ person: Person; index: number } | null>(null);
  const [name, setName] = useState("");

  function removePerson(id: string) {
    const index = people.findIndex((person) => person.id === id);
    if (index < 0) return;
    setDeleted({ person: people[index], index });
    setPeople(people.filter((person) => person.id !== id));
    navigator.vibrate?.(18);
  }

  return (
    <div className="grid min-h-80 content-start gap-4 rounded-[16px] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]">
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        setPeople([...people, { id: crypto.randomUUID(), name: name.trim() }]);
        setName("");
      }}>
        <label className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Nama teman</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nama" className="mt-2 min-h-11 w-full rounded-xl bg-[var(--fill)] px-3 text-base" />
        </label>
        <button type="submit" className="min-h-11 self-end rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-white">Tambah</button>
      </form>
      <PersonChips people={people} onRemove={removePerson} />
      {deleted ? (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-[var(--ink)] py-2 pl-3 pr-2 text-sm text-white">
          <span>{deleted.person.name} dihapus</span>
          <button type="button" onClick={() => {
            const next = [...people];
            next.splice(deleted.index, 0, deleted.person);
            setPeople(next);
            setDeleted(null);
          }} className="inline-flex min-h-11 items-center gap-1 px-3">
            <Undo2 className="size-4" aria-hidden="true" />Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
