"use client";

import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RollingNumber } from "@/components/craft/rolling-number";
import { calculateSplit, createId, currency, decodeState, encodeState, initialState, type BillItem, type SplitState } from "@/lib/split";

const storageKey = "patungan:last-state";

export function PatunganApp() {
  const [state, setState] = useState(initialState);
  const [personName, setPersonName] = useState("");
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => calculateSplit(state), [state]);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = decodeState(params.get("s"));
    const fromStorage = decodeState(window.localStorage.getItem(storageKey));
    if (fromUrl || fromStorage) setState(fromUrl ?? fromStorage ?? initialState);
  }, []);

  useEffect(() => {
    const encoded = encodeState(state);
    window.localStorage.setItem(storageKey, encoded);
    const url = new URL(window.location.href);
    url.searchParams.set("s", encoded);
    window.history.replaceState(null, "", url);
  }, [state]);

  function updateItem(id: string, next: Partial<BillItem>) {
    setState((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...next } : item)),
    }));
  }

  function addPerson() {
    const name = personName.trim();
    if (!name) return;
    const person = { id: createId(name), name };
    setState((current) => ({
      ...current,
      people: [...current.people, person],
      payerId: current.payerId || person.id,
    }));
    setPersonName("");
  }

  function removePerson(id: string) {
    setState((current) => {
      const people = current.people.filter((person) => person.id !== id);
      return {
        ...current,
        people,
        payerId: current.payerId === id ? people[0]?.id ?? "" : current.payerId,
        items: current.items.map((item) => ({ ...item, people: item.people.filter((personId) => personId !== id) })),
        paid: Object.fromEntries(Object.entries(current.paid).filter(([personId]) => personId !== id)),
      };
    });
  }

  function toggleItemPerson(itemId: string, personId: string) {
    const item = state.items.find((entry) => entry.id === itemId);
    if (!item) return;
    const people = item.people.includes(personId) ? item.people.filter((id) => id !== personId) : [...item.people, personId];
    updateItem(itemId, { people });
  }

  function addItem() {
    setState((current) => ({
      ...current,
      items: [...current.items, { id: createId("item"), label: "Item baru", amount: 0, people: current.people.map((person) => person.id) }],
    }));
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-6xl gap-6 px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:grid-cols-[minmax(0,1fr)_380px] md:px-6 md:py-8">
      <section className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-monoish text-xs uppercase tracking-[0.12em] text-[var(--accent-dark)]">Patungan</p>
            <h1 className="mt-2 max-w-[11ch] text-5xl font-semibold leading-[0.95] text-balance md:text-7xl">Bagi bill tanpa drama.</h1>
          </div>
          <a
            href="/craft"
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--paper)] px-4 text-sm font-medium text-[var(--ink)] shadow-[var(--surface-shadow)] active:scale-[0.96] motion-safe:transition-transform"
          >
            Lihat craft
          </a>
        </header>

        <div className="grid gap-4 rounded-[1.75rem] bg-[var(--paper)] p-4 shadow-[var(--surface-shadow)] md:grid-cols-3">
          <NumberField label="Total manual" value={state.total} onChange={(total) => setState((current) => ({ ...current, total }))} />
          <NumberField label="Pajak %" value={state.taxPct} onChange={(taxPct) => setState((current) => ({ ...current, taxPct }))} />
          <NumberField label="Service %" value={state.servicePct} onChange={(servicePct) => setState((current) => ({ ...current, servicePct }))} />
        </div>

        <section className="rounded-[1.75rem] bg-[var(--paper)] p-4 shadow-[var(--surface-shadow)]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Orang</h2>
              <p className="text-sm text-[var(--muted)]">Pilih siapa yang bayarin sisa pembulatan.</p>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addPerson();
              }}
            >
              <label className="sr-only" htmlFor="person-name">
                Nama orang
              </label>
              <input
                id="person-name"
                value={personName}
                onChange={(event) => setPersonName(event.target.value)}
                placeholder="Nama"
                className="min-h-11 w-32 rounded-full border border-[var(--line)] bg-transparent px-4 text-base outline-offset-4 placeholder:text-[var(--muted)]"
              />
              <button type="submit" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--ink)] text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform" aria-label="Tambah orang">
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <AnimatePresence initial={false}>
              {state.people.map((person) => (
                <motion.div
                  key={person.id}
                  initial={reduceMotion ? false : { opacity: 0, transform: "translateY(-6px)" }}
                  animate={{ opacity: 1, transform: "translateY(0)" }}
                  exit={{ opacity: 0 }}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--paper-soft)] pl-3 pr-1 text-sm font-medium"
                >
                  <button
                    type="button"
                    aria-pressed={state.payerId === person.id}
                    onClick={() => setState((current) => ({ ...current, payerId: person.id }))}
                    className="min-h-9 rounded-full px-2"
                  >
                    {person.name}
                  </button>
                  <button type="button" aria-label={`Hapus ${person.name}`} onClick={() => removePerson(person.id)} className="grid min-h-9 min-w-9 place-items-center rounded-full text-[var(--muted)]">
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </section>

        <section className="space-y-3 rounded-[1.75rem] bg-[var(--paper)] p-4 shadow-[var(--surface-shadow)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Item</h2>
            <button type="button" onClick={addItem} className="min-h-11 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform">
              Tambah item
            </button>
          </div>
          {state.items.map((item) => (
            <div key={item.id} className="rounded-[1.25rem] bg-[var(--paper-soft)] p-3">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
                <label className="grid gap-1 text-sm font-medium">
                  Nama item
                  <input value={item.label} onChange={(event) => updateItem(item.id, { label: event.target.value })} className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-base" />
                </label>
                <NumberField label="Harga" value={item.amount} onChange={(amount) => updateItem(item.id, { amount })} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {state.people.map((person) => (
                  <button
                    type="button"
                    key={person.id}
                    aria-pressed={item.people.includes(person.id)}
                    onClick={() => toggleItemPerson(item.id, person.id)}
                    className={`min-h-10 rounded-full px-3 text-sm font-medium active:scale-[0.96] motion-safe:transition-[transform,background-color] motion-safe:duration-150 ${
                      item.people.includes(person.id) ? "bg-[var(--mint)] text-[var(--ink)]" : "bg-[var(--paper)] text-[var(--muted)]"
                    }`}
                  >
                    {person.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </section>

      <aside className="md:sticky md:top-6 md:self-start">
        <section className="rounded-[1.75rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]">
          <div className="receipt-edge -mx-5 -mt-5 rounded-t-[1.75rem] bg-[var(--ink)] p-5 text-[var(--paper)]">
            <p className="text-sm opacity-75">Total setelah pajak & service</p>
            <div className="mt-3">
              <RollingNumber value={result.roundedTotal} />
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {result.shares.map((share) => (
              <div key={share.id} className="flex items-center justify-between gap-3 rounded-[1rem] bg-[var(--paper-soft)] p-3">
                <div>
                  <p className="font-medium">{share.name}</p>
                  <p className="text-xs text-[var(--muted)]">{share.id === result.payer.id && result.remainder ? `+${currency.format(result.remainder)} pembulatan` : "Bagian makan"}</p>
                </div>
                <div className="text-right">
                  <p className="font-monoish font-semibold">{currency.format(share.rounded)}</p>
                  <button
                    type="button"
                    aria-pressed={share.paid}
                    onClick={() =>
                      setState((current) => ({
                        ...current,
                        paid: { ...current.paid, [share.id]: !current.paid[share.id] },
                      }))
                    }
                    className="mt-1 min-h-9 rounded-full px-3 text-xs font-medium text-[var(--accent-dark)]"
                  >
                    {share.paid ? "Lunas" : "Belum"}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform"
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? "Link tersalin" : "Copy link patungan"}
          </button>
        </section>
      </aside>
    </main>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <label htmlFor={id} className="grid gap-1 text-sm font-medium">
      {label}
      <input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="font-monoish min-h-11 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-base"
      />
    </label>
  );
}
