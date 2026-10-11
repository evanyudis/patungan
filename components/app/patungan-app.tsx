"use client";

import { Check, Copy, Plus, Trash2, Undo2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { PaidButton } from "@/components/craft/paid-button";
import { RollingNumber } from "@/components/craft/rolling-number";
import { TearReceipt } from "@/components/craft/tear-receipt";
import { calculateSplit, createId, currency, decodeState, encodeState, initialState, type BillItem, type Person, type SplitMode, type SplitState } from "@/lib/split";

const storageKey = "patungan:last-state";

type DeletedPerson = {
  person: Person;
  previous: SplitState;
};

function pulse(ms = 18) {
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

export function PatunganApp() {
  const [state, setState] = useState(initialState);
  const [personName, setPersonName] = useState("");
  const [copied, setCopied] = useState(false);
  const [deletedPerson, setDeletedPerson] = useState<DeletedPerson | null>(null);
  const [receiptDone, setReceiptDone] = useState(false);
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
      const removed = current.people.find((person) => person.id === id);
      if (!removed) return current;
      pulse();
      const people = current.people.filter((person) => person.id !== id);
      setDeletedPerson({ person: removed, previous: current });
      return {
        ...current,
        people,
        payerId: current.payerId === id ? people[0]?.id ?? "" : current.payerId,
        items: current.items.map((item) => ({ ...item, people: item.people.filter((personId) => personId !== id) })),
        paid: Object.fromEntries(Object.entries(current.paid).filter(([personId]) => personId !== id)),
      };
    });
  }

  function undoRemovePerson() {
    if (!deletedPerson) return;
    setState(deletedPerson.previous);
    setDeletedPerson(null);
  }

  useEffect(() => {
    if (!deletedPerson) return;
    const timeout = window.setTimeout(() => setDeletedPerson(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [deletedPerson]);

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

  function removeItem(id: string) {
    pulse();
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
  }

  function setMode(mode: SplitMode) {
    setState((current) => ({ ...current, mode }));
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <>
      <main className="safe-page safe-page-bottom mx-auto grid min-h-dvh w-full max-w-6xl gap-6 md:grid-cols-[minmax(0,1fr)_380px]">
      <section className="space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-pixel text-xs uppercase text-[var(--accent-dark)]">Patungan</p>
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
          <fieldset className="grid gap-2 md:col-span-3">
            <legend className="text-sm font-medium">Mode bagi</legend>
            <div className="inline-grid grid-cols-2 rounded-full bg-[var(--paper-soft)] p-1">
              <ModeButton active={state.mode === "even"} onClick={() => setMode("even")}>
                Bagi rata
              </ModeButton>
              <ModeButton active={state.mode === "perItem"} onClick={() => setMode("perItem")}>
                Per item
              </ModeButton>
            </div>
          </fieldset>
          {state.mode === "even" ? (
            <NumberField label="Total manual" value={state.total} onChange={(total) => setState((current) => ({ ...current, total }))} />
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--line)] px-3 py-2 text-sm text-[var(--muted)]">
              <span className="font-medium text-[var(--ink)]">Total manual nonaktif</span>
              <br />
              Mode per item menghitung dari daftar item.
            </div>
          )}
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
                autoCapitalize="words"
                autoComplete="off"
                enterKeyHint="done"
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
                  initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto", transform: "translateY(0)" }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, transform: "translateX(32px)" }}
                  transition={{ type: "spring", duration: 0.38, bounce: 0 }}
                  drag={reduceMotion ? false : "x"}
                  dragConstraints={{ left: 0, right: 80 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x > 64) removePerson(person.id);
                  }}
                  className="drag-x inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--paper-soft)] pl-3 pr-1 text-sm font-medium"
                >
                  <button
                    type="button"
                    aria-pressed={state.payerId === person.id}
                    onClick={() => setState((current) => ({ ...current, payerId: person.id }))}
                    className={`min-h-11 rounded-full px-3 ${state.payerId === person.id ? "bg-[var(--ink)] text-[var(--paper)]" : ""}`}
                  >
                    {person.name}
                    {state.payerId === person.id ? <span className="font-pixel ml-1 text-[10px] uppercase">bayar</span> : null}
                  </button>
                  <button type="button" aria-label={`Hapus ${person.name}`} onClick={() => removePerson(person.id)} className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--muted)]">
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {deletedPerson ? (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, transform: "translateY(8px)" }}
                animate={{ opacity: 1, transform: "translateY(0)" }}
                exit={{ opacity: 0 }}
                className="mt-3 flex items-center justify-between gap-3 rounded-full bg-[var(--ink)] py-2 pl-4 pr-2 text-sm text-[var(--paper)]"
              >
                <span>{deletedPerson.person.name} dihapus</span>
                <button type="button" onClick={undoRemovePerson} className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-medium">
                  <Undo2 className="size-4" aria-hidden="true" />
                  Undo
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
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
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px_44px]">
                <label className="grid gap-1 text-sm font-medium">
                  Nama item
                  <input
                    value={item.label}
                    onChange={(event) => updateItem(item.id, { label: event.target.value })}
                    autoCapitalize="words"
                    autoComplete="off"
                    enterKeyHint="done"
                    className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-base"
                  />
                </label>
                <NumberField label="Harga" value={item.amount} onChange={(amount) => updateItem(item.id, { amount })} />
                <button type="button" aria-label={`Hapus ${item.label}`} onClick={() => removeItem(item.id)} className="self-end grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--danger)]">
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-3 flex min-h-10 flex-wrap gap-2">
                {state.people
                  .filter((person) => item.people.includes(person.id))
                  .map((person) => (
                    <motion.span
                      key={person.id}
                      layoutId={reduceMotion ? undefined : `item-${item.id}-person-${person.id}`}
                      transition={{ type: "spring", duration: 0.42, bounce: 0 }}
                      className="chip inline-flex min-h-11 items-center rounded-full bg-[var(--mint)] px-3 text-sm font-medium text-[var(--ink)]"
                    >
                      {person.name}
                    </motion.span>
                  ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {state.people.map((person) => (
                  <button
                    type="button"
                    key={person.id}
                    aria-pressed={item.people.includes(person.id)}
                    onClick={() => toggleItemPerson(item.id, person.id)}
                    className={`min-h-11 rounded-full px-3 text-sm font-medium active:scale-[0.96] motion-safe:transition-[transform,background-color] motion-safe:duration-150 ${
                      item.people.includes(person.id) ? "bg-[var(--mint)] text-[var(--ink)]" : "bg-[var(--paper)] text-[var(--muted)]"
                    }`}
                  >
                    {!item.people.includes(person.id) ? <motion.span layoutId={reduceMotion ? undefined : `item-${item.id}-person-${person.id}`}>{person.name}</motion.span> : person.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </section>

      <aside className="md:sticky md:top-6 md:self-start">
        <TearReceipt
          title="Total setelah pajak & service"
          total={<RollingNumber value={result.roundedTotal} />}
          torn={receiptDone}
          onTornChange={setReceiptDone}
        >
          <div className="space-y-3">
            {result.shares.map((share) => (
              <div key={share.id} className="flex items-center justify-between gap-3 rounded-[1rem] bg-[var(--paper-soft)] p-3">
                <div>
                  <p className="font-medium">{share.name}</p>
                  <p className="text-xs text-[var(--muted)]">{share.id === result.payer.id ? "Pembayar" : "Bagian makan"}</p>
                </div>
                <div className="text-right">
                  <RollingNumber value={share.rounded} className="justify-end text-lg" />
                  <div className="mt-2">
                    <PaidButton
                      paid={share.paid}
                      onChange={(paid) =>
                        setState((current) => ({
                          ...current,
                          paid: { ...current.paid, [share.id]: paid },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
            <div className="rounded-[1rem] bg-[var(--paper-soft)] p-3 text-xs text-[var(--muted)]">
              Sisa pembulatan {currency.format(result.remainder)} masuk ke {result.payer.name}.
            </div>
            {receiptDone ? <p className="text-xs text-[var(--accent-dark)]">Struk selesai. Reset kalau mau koreksi lagi.</p> : null}
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] active:scale-[0.96] motion-safe:transition-transform"
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? "Link tersalin" : "Copy link patungan"}
          </button>
        </TearReceipt>
      </aside>
      </main>
      <div className="safe-bottom-bar fixed z-20 md:hidden">
        <div className="flex items-center justify-between gap-3 rounded-full bg-[var(--ink)] p-2 pl-4 text-[var(--paper)] shadow-[var(--surface-shadow)]">
          <div className="min-w-0">
            <p className="text-xs text-[var(--paper)] opacity-70">Total</p>
            <RollingNumber value={result.roundedTotal} className="justify-start text-lg" />
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--paper)] px-4 text-sm font-medium text-[var(--ink)] active:scale-[0.96] motion-safe:transition-transform"
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? "Tersalin" : "Copy link"}
          </button>
        </div>
      </div>
    </>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const reactId = useId();
  const id = `${reactId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isPercent = label.includes("%");

  return (
    <label htmlFor={id} className="grid gap-1 text-sm font-medium">
      {label}
      <input
        id={id}
        inputMode={isPercent ? "decimal" : "numeric"}
        pattern={isPercent ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"}
        enterKeyHint="done"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="font-monoish min-h-11 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 text-base"
      />
    </label>
  );
}

function ModeButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 rounded-full px-4 text-sm font-medium active:scale-[0.96] motion-safe:transition-[transform,background-color] motion-safe:duration-150 ${
        active ? "bg-[var(--ink)] text-[var(--paper)]" : "text-[var(--muted)]"
      }`}
    >
      {children}
    </button>
  );
}
