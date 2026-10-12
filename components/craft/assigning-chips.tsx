"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { useId, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Person = { id: string; name: string };
const demoPeople = [{ id: "evan", name: "Evan" }, { id: "dita", name: "Dita" }, { id: "rio", name: "Rio" }];

export function AssigningChipsDemo() {
  return <div className="grid min-h-80 content-start gap-4 rounded-2xl bg-background p-5">
    <p className="text-sm">Sate ayam · Rp94.000</p>
    <AssigningChips people={demoPeople} defaultValue={["evan"]} />
  </div>;
}

export function AssigningChips({ people = demoPeople, value, defaultValue = [], onChange, layoutIdPrefix, enterStagger = false }: {
  people?: Person[]; value?: string[]; defaultValue?: string[]; onChange?: (value: string[]) => void;
  layoutIdPrefix?: string; enterStagger?: boolean;
}) {
  const [internal, setInternal] = useState(defaultValue);
  const assigned = value ?? internal;
  const ordered = [...people].sort((a, b) => Number(assigned.includes(b.id)) - Number(assigned.includes(a.id)));
  const reduced = useReducedMotion();
  const id = useId();
  // A local group owns position changes. The legacy prefix remains API-compatible.
  const group = `${id}-${layoutIdPrefix ?? "assignment"}`;
  return <LayoutGroup id={group}>
    <ToggleGroup type="multiple" value={assigned} onValueChange={(next) => {
      if (value === undefined) setInternal(next);
      onChange?.(next);
    }} spacing={2} className="flex flex-wrap justify-start gap-2" aria-label="Orang untuk pesanan ini">
      {ordered.map((person, index) => <motion.div key={person.id} layout={reduced ? false : "position"}
        initial={enterStagger && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }}
        transition={{ opacity: { delay: enterStagger && !reduced ? index * 0.03 : 0, duration: 0.15 }, layout: { type: "spring", duration: 0.35, bounce: 0 } }} className="max-w-full">
        <ToggleGroupItem value={person.id} variant="outline" aria-pressed={assigned.includes(person.id)}
          className="min-h-11 min-w-11 max-w-full rounded-full border border-border bg-background px-3 font-normal text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          {assigned.includes(person.id) ? <Check className="size-4" aria-hidden="true" /> : null}
          <span className="truncate" title={person.name}>{person.name}</span>
        </ToggleGroupItem>
      </motion.div>)}
    </ToggleGroup>
  </LayoutGroup>;
}
