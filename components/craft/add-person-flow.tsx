"use client";

import { Check, Undo2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { useState } from "react";

type Person = { id: string; name: string };
const starter = [{ id: "evan", name: "Evan" }, { id: "dita", name: "Dita" }];

export function PersonChips({ people, payerId, onPayerChange, onRemove, layoutIdPrefix }: {
  people: Person[];
  payerId?: string;
  onPayerChange?: (id: string) => void;
  onRemove: (id: string) => void;
  layoutIdPrefix?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="flex flex-wrap gap-2">
      <AnimatePresence initial={false} mode="popLayout">
        {people.map((person) => (
          <motion.div key={person.id}
            drag={reduceMotion ? false : "x"}
            dragSnapToOrigin dragMomentum={false}
            dragConstraints={{ left: 0, right: 96 }}
            dragTransition={{ bounceStiffness: 600, bounceDamping: 50 }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 72 || (info.offset.x > 20 && info.velocity.x > 500)) onRemove(person.id);
            }}
            layout={reduceMotion ? false : "position"}
            layoutId={!reduceMotion && layoutIdPrefix ? `${layoutIdPrefix}${person.id}` : undefined}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={reduceMotion ? { duration: 0.15, ease: "easeInOut" } : { type: "spring", duration: 0.35, bounce: 0 }}
            className="flex max-w-full items-center gap-1 rounded-xl [touch-action:pan-y]">
            <Toggle variant="outline" pressed={payerId === person.id} disabled={!onPayerChange}
              aria-label={onPayerChange ? `${person.name}, ${payerId === person.id ? "Yang bayar" : "Jadikan pembayar"}` : person.name}
              onPressedChange={() => onPayerChange?.(person.id)}
              className="grid h-auto min-h-16 min-w-11 justify-items-start gap-1 px-3 disabled:opacity-100 py-2 text-left font-normal data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
              <span className="max-w-[24ch] truncate" title={person.name}>{person.name}</span>
              {onPayerChange ? <span className={`flex items-center gap-1 text-[13px] ${payerId === person.id ? "" : "text-muted-foreground"}`}>
                {payerId === person.id ? <Check className="size-3" aria-hidden="true" /> : null}
                {payerId === person.id ? "Yang bayar" : "Jadikan pembayar"}
              </span> : null}
            </Toggle>
            <Button variant="ghost" size="icon" aria-label={`Hapus ${person.name}`} onClick={() => onRemove(person.id)} className="text-muted-foreground">
              <X className="size-4" aria-hidden="true" />
            </Button>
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
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(18);
  }

  return (
    <div className="grid min-h-80 content-start gap-4 rounded-[16px] bg-[var(--background)] p-5">
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        setPeople([...people, { id: crypto.randomUUID(), name: name.trim() }]);
        setName("");
      }}>
        <div className="min-w-0 flex-1">
          <Label htmlFor="craft-person-name">Nama teman</Label>
          <Input id="craft-person-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nama" className="mt-2 min-h-11 w-full rounded-xl bg-[var(--card)] px-3 text-base" />
        </div>
        <Button type="submit" className="min-h-11 self-end px-4">Tambah</Button>
      </form>
      <PersonChips people={people} onRemove={removePerson} />
      {deleted ? (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-[var(--foreground)] py-2 pl-3 pr-2 text-sm text-white">
          <span>{deleted.person.name} dihapus</span>
          <Button type="button" onClick={() => {
            const next = [...people];
            next.splice(deleted.index, 0, deleted.person);
            setPeople(next);
            setDeleted(null);
          }} className="inline-flex min-h-11 items-center gap-1 px-3">
            <Undo2 className="size-4" aria-hidden="true" />Undo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
