"use client";

import { Check, ChevronLeft, Copy, Plus, Trash2, Undo2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useState } from "react";
import { LunasTearRow } from "@/components/craft/lunas-tear-row";
import { RollingNumber } from "@/components/craft/rolling-number";
import { calculateSplit, createId, currency, decodeState, encodeState, initialState, type BillItem, type Person, type SplitMode, type SplitState } from "@/lib/split";

const storageKey = "patungan:last-state";
const stepParam = "step";
const steps = ["Siapa aja?", "Pesan apa aja?", "Pajak & service", "Struk"] as const;

type StepIndex = 0 | 1 | 2 | 3;
type DeletedPerson = { person: Person; previous: SplitState };

function pulse(ms = 18) {
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

function isCompleteBill(state: SplitState) {
  return state.people.length > 0 && (state.mode === "even" ? state.total > 0 : state.items.some((item) => item.amount > 0));
}

function readStep(value: string | null): StepIndex | null {
  const step = Number(value);
  return step >= 0 && step <= 3 ? (step as StepIndex) : null;
}

export function PatunganApp() {
  const [state, setState] = useState(initialState);
  const [step, setStep] = useState<StepIndex>(0);
  const [personName, setPersonName] = useState("");
  const [copied, setCopied] = useState(false);
  const [deletedPerson, setDeletedPerson] = useState<DeletedPerson | null>(null);
  const [direction, setDirection] = useState(1);
  const reduceMotion = useReducedMotion();
  const result = useMemo(() => calculateSplit(state), [state]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = decodeState(params.get("s"));
    const fromStorage = decodeState(window.localStorage.getItem(storageKey));
    const nextState = fromUrl ?? fromStorage ?? initialState;
    setState(nextState);
    setStep(readStep(params.get(stepParam)) ?? (fromUrl && isCompleteBill(nextState) ? 3 : 0));
  }, []);

  useEffect(() => {
    const encoded = encodeState(state);
    window.localStorage.setItem(storageKey, encoded);
    const url = new URL(window.location.href);
    url.searchParams.set("s", encoded);
    url.searchParams.set(stepParam, String(step));
    window.history.replaceState(null, "", url);
  }, [state, step]);

  useEffect(() => {
    if (!deletedPerson) return;
    const timeout = window.setTimeout(() => setDeletedPerson(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [deletedPerson]);

  const invalidReason = getInvalidReason(state, step);

  function goTo(next: StepIndex) {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  }

  function nextStep() {
    if (invalidReason) return;
    if (step < 3) goTo((step + 1) as StepIndex);
    else copyLink();
  }

  function addPerson() {
    const name = personName.trim();
    if (!name) return;
    const person = { id: createId(name), name };
    setState((current) => ({
      ...current,
      people: [...current.people, person],
      payerId: current.payerId || person.id,
      items: current.items.map((item) => ({ ...item, people: [...new Set([...item.people, person.id])] })),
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

  function updateItem(id: string, next: Partial<BillItem>) {
    setState((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...next } : item)),
    }));
  }

  function addItem() {
    setState((current) => ({
      ...current,
      items: [...current.items, { id: createId("item"), label: "", amount: 0, people: current.people.map((person) => person.id) }],
    }));
  }

  function removeItem(id: string) {
    pulse();
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
  }

  function setMode(mode: SplitMode) {
    setState((current) => ({ ...current, mode }));
  }

  function toggleItemPerson(itemId: string, personId: string) {
    const item = state.items.find((entry) => entry.id === itemId);
    if (!item) return;
    const people = item.people.includes(personId) ? item.people.filter((id) => id !== personId) : [...item.people, personId];
    updateItem(itemId, { people });
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    pulse(12);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  const variants = {
    enter: (dir: number) => (reduceMotion ? { opacity: 1 } : { opacity: 0, x: dir * 28 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => (reduceMotion ? { opacity: 0 } : { opacity: 0, x: dir * -28 }),
  };

  return (
    <main className="safe-page safe-page-bottom mx-auto flex min-h-dvh w-full max-w-[440px] flex-col">
      <header className="sticky top-0 z-10 -mx-4 bg-[color-mix(in_oklch,var(--paper)_88%,transparent)] px-4 pb-3 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
        <div className="grid grid-cols-[44px_1fr_64px] items-center">
          <button type="button" onClick={() => goTo((step - 1) as StepIndex)} disabled={step === 0} aria-label="Kembali" className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--ink)] disabled:opacity-0">
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <div className="text-center">
            <p className="text-[17px] font-semibold leading-6">{steps[step]}</p>
            <p className="font-monoish text-xs text-[var(--muted)]">{step + 1} dari 4</p>
          </div>
          <a href="/craft" className="justify-self-end rounded-full px-3 py-2 text-sm font-medium text-[var(--accent)]">
            Craft
          </a>
        </div>
        <div className="mt-2 h-1 rounded-full bg-[var(--fill)]">
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200 ease-[var(--ease-out)]" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.section
          key={step}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.32, 0.72, 0, 1] }}
          className="flex-1 py-5"
        >
          {step === 0 ? (
            <PeopleStep state={state} personName={personName} setPersonName={setPersonName} addPerson={addPerson} removePerson={removePerson} setState={setState} deletedPerson={deletedPerson} undoRemovePerson={undoRemovePerson} reduceMotion={Boolean(reduceMotion)} />
          ) : null}
          {step === 1 ? <OrderStep state={state} setState={setState} setMode={setMode} updateItem={updateItem} addItem={addItem} removeItem={removeItem} toggleItemPerson={toggleItemPerson} reduceMotion={Boolean(reduceMotion)} /> : null}
          {step === 2 ? <FeesStep state={state} setState={setState} /> : null}
          {step === 3 ? <ReceiptStep state={state} setState={setState} result={result} copied={copied} copyLink={copyLink} goTo={goTo} /> : null}
        </motion.section>
      </AnimatePresence>

      <div className="safe-bottom-bar fixed z-20 mx-auto w-full max-w-[408px]">
        <button
          type="button"
          onClick={nextStep}
          disabled={Boolean(invalidReason)}
          className="flex min-h-14 w-full items-center justify-center rounded-[18px] bg-[var(--accent)] px-5 text-[17px] font-semibold text-white shadow-[0_10px_28px_-18px_rgb(119_69_32)] active:scale-[0.98] disabled:bg-[var(--fill-strong)] disabled:text-[var(--muted)] motion-safe:transition-[transform,background-color]"
        >
          {invalidReason ?? (step === 3 ? (copied ? "Link tersalin" : "Bagikan") : "Lanjut")}
        </button>
      </div>
    </main>
  );
}

function PeopleStep({ state, personName, setPersonName, addPerson, removePerson, setState, deletedPerson, undoRemovePerson, reduceMotion }: {
  state: SplitState;
  personName: string;
  setPersonName: (value: string) => void;
  addPerson: () => void;
  removePerson: (id: string) => void;
  setState: React.Dispatch<React.SetStateAction<SplitState>>;
  deletedPerson: DeletedPerson | null;
  undoRemovePerson: () => void;
  reduceMotion: boolean;
}) {
  return (
    <div className="space-y-5">
      <StepIntro title="Mulai dari nama dulu." body="Satu baris awal sudah disiapkan. Tambah teman, lalu pilih siapa yang bayar di kasir." />
      <form
        className="group-list p-2"
        onSubmit={(event) => {
          event.preventDefault();
          addPerson();
        }}
      >
        <label className="row">
          <span className="row-label">Tambah orang</span>
          <input value={personName} onChange={(event) => setPersonName(event.target.value)} placeholder="Nama" autoCapitalize="words" autoComplete="off" enterKeyHint="done" className="row-input text-right" />
          <button type="submit" aria-label="Tambah orang" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--accent)] text-white active:scale-[0.96] motion-safe:transition-transform">
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </label>
      </form>

      <div className="group-list overflow-hidden">
        <AnimatePresence initial={false}>
          {state.people.map((person) => (
            <motion.div
              key={person.id}
              initial={reduceMotion ? false : { opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 40 }}
              transition={{ type: "spring", duration: 0.34, bounce: 0 }}
              drag={reduceMotion ? false : "x"}
              dragConstraints={{ left: 0, right: 96 }}
              onDragEnd={(_, info) => {
                if (info.offset.x > 72) removePerson(person.id);
              }}
              className="drag-x row border-b border-[var(--line)] last:border-b-0"
            >
              <button type="button" onClick={() => setState((current) => ({ ...current, payerId: person.id }))} className="min-w-0 flex-1 py-3 text-left">
                <span className="block truncate text-[17px] font-medium">{person.name}</span>
                <span className="block text-sm text-[var(--muted)]">{state.payerId === person.id ? "Yang bayar" : "Tap untuk pilih pembayar"}</span>
              </button>
              <span className={`grid size-6 place-items-center rounded-full border ${state.payerId === person.id ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--line-strong)]"}`}>
                {state.payerId === person.id ? <Check className="size-4" aria-hidden="true" /> : null}
              </span>
              <button type="button" aria-label={`Hapus ${person.name}`} onClick={() => removePerson(person.id)} className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--danger)]">
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {deletedPerson ? (
          <motion.div initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center justify-between rounded-[18px] bg-[var(--ink)] py-2 pl-4 pr-2 text-sm text-white">
            <span>{deletedPerson.person.name} dihapus</span>
            <button type="button" onClick={undoRemovePerson} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold">
              <Undo2 className="size-4" aria-hidden="true" />
              Undo
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function OrderStep({ state, setState, setMode, updateItem, addItem, removeItem, toggleItemPerson, reduceMotion }: {
  state: SplitState;
  setState: React.Dispatch<React.SetStateAction<SplitState>>;
  setMode: (mode: SplitMode) => void;
  updateItem: (id: string, next: Partial<BillItem>) => void;
  addItem: () => void;
  removeItem: (id: string) => void;
  toggleItemPerson: (itemId: string, personId: string) => void;
  reduceMotion: boolean;
}) {
  return (
    <div className="space-y-5">
      <StepIntro title="Pilih cara paling cepat." body="Bagi rata cukup isi total. Kalau mau detail, pindah ke per item dan tap nama di tiap pesanan." />
      <div className="segmented" role="radiogroup" aria-label="Mode bagi">
        <ModeButton active={state.mode === "even"} onClick={() => setMode("even")}>Bagi rata</ModeButton>
        <ModeButton active={state.mode === "perItem"} onClick={() => setMode("perItem")}>Per item</ModeButton>
      </div>

      {state.mode === "even" ? (
        <div className="group-list p-2">
          <NumberField label="Total struk" value={state.total} onChange={(total) => setState((current) => ({ ...current, total }))} />
        </div>
      ) : (
        <div className="space-y-3">
          {state.items.map((item, index) => (
            <div key={item.id} className="group-list p-2">
              <div className="row border-b border-[var(--line)]">
                <label className="min-w-0 flex-1">
                  <span className="row-label">Item {index + 1}</span>
                  <input value={item.label} onChange={(event) => updateItem(item.id, { label: event.target.value })} placeholder="Nama pesanan" autoCapitalize="words" autoComplete="off" enterKeyHint="next" className="mt-1 w-full bg-transparent text-[17px] font-medium outline-none" />
                </label>
                <button type="button" aria-label={`Hapus ${item.label || `item ${index + 1}`}`} onClick={() => removeItem(item.id)} className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--danger)]">
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
              <NumberField label="Harga" value={item.amount} onChange={(amount) => updateItem(item.id, { amount })} />
              <div className="px-3 pb-3">
                <p className="mb-2 text-sm font-medium text-[var(--muted)]">Dibagi ke</p>
                <div className="flex min-h-11 flex-wrap gap-2">
                  {state.people.map((person) => (
                    <button key={person.id} type="button" aria-pressed={item.people.includes(person.id)} onClick={() => toggleItemPerson(item.id, person.id)} className={`chip min-h-11 rounded-full px-3 text-sm font-semibold active:scale-[0.96] motion-safe:transition-[transform,background-color] ${item.people.includes(person.id) ? "bg-[var(--accent-soft)] text-[var(--ink)]" : "bg-[var(--fill)] text-[var(--muted)]"}`}>
                      <motion.span layoutId={reduceMotion ? undefined : `item-${item.id}-person-${person.id}`}>{person.name}</motion.span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
          <button type="button" onClick={addItem} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-[var(--fill)] text-[17px] font-semibold text-[var(--accent)] active:scale-[0.98] motion-safe:transition-transform">
            <Plus className="size-5" aria-hidden="true" />
            Tambah item
          </button>
        </div>
      )}
    </div>
  );
}

function FeesStep({ state, setState }: { state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>> }) {
  const taxOn = state.taxPct > 0;
  const serviceOn = state.servicePct > 0;

  return (
    <div className="space-y-5">
      <StepIntro title="Pajak dan service bisa santai." body="Default warung/resto umum sudah disiapkan. Matikan kalau struknya bersih." />
      <div className="group-list p-2">
        <FeeRow label="Pajak" enabled={taxOn} value={state.taxPct || 10} onEnabledChange={(enabled) => setState((current) => ({ ...current, taxPct: enabled ? 10 : 0 }))} onValueChange={(taxPct) => setState((current) => ({ ...current, taxPct }))} />
        <div className="mx-3 border-t border-[var(--line)]" />
        <FeeRow label="Service" enabled={serviceOn} value={state.servicePct || 5} onEnabledChange={(enabled) => setState((current) => ({ ...current, servicePct: enabled ? 5 : 0 }))} onValueChange={(servicePct) => setState((current) => ({ ...current, servicePct }))} />
      </div>
    </div>
  );
}

function ReceiptStep({ state, setState, result, copied, copyLink, goTo }: {
  state: SplitState;
  setState: React.Dispatch<React.SetStateAction<SplitState>>;
  result: ReturnType<typeof calculateSplit>;
  copied: boolean;
  copyLink: () => void;
  goTo: (step: StepIndex) => void;
}) {
  const reduceMotion = useReducedMotion();
  const unpaidShares = result.shares.filter((share) => !share.paid);
  const paidShares = result.shares.filter((share) => share.paid);
  const setSharePaid = (id: string, paid: boolean) => {
    setState((current) => ({ ...current, paid: { ...current.paid, [id]: paid } }));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <SummaryButton label="Orang" value={`${state.people.length}`} onClick={() => goTo(0)} />
        <SummaryButton label="Pesanan" value={state.mode === "even" ? "Rata" : `${state.items.length}`} onClick={() => goTo(1)} />
        <SummaryButton label="Biaya" value={`${state.taxPct + state.servicePct}%`} onClick={() => goTo(2)} />
      </div>
      <div>
        <motion.div layout className="rounded-[1.4rem] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]">
          <div>
            <p className="text-sm text-[var(--muted)]">Total patungan</p>
            <div className="mt-2">
              <RollingNumber value={result.roundedTotal} />
            </div>
          </div>
          <div className="receipt-row-stack mt-5 space-y-2">
            <AnimatePresence initial={false}>
              {unpaidShares.map((share) => (
                <LunasTearRow key={share.id} share={share} payerId={result.payer.id} paid={false} onPaidChange={(paid) => setSharePaid(share.id, paid)} exitDown />
              ))}
            </AnimatePresence>
          </div>
          <div className="rounded-[14px] bg-[var(--fill)] p-3 text-sm text-[var(--muted)]">
            Sisa pembulatan {currency.format(result.remainder)} masuk ke {result.payer.name}.
          </div>
          <button type="button" onClick={copyLink} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-[var(--ink)] px-4 text-[17px] font-semibold text-white active:scale-[0.98] motion-safe:transition-transform">
            {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
            {copied ? "Link tersalin" : "Bagikan link"}
          </button>
        </motion.div>
        <AnimatePresence initial={false}>
          {paidShares.length ? (
            <motion.div
              layout
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduceMotion ? { duration: 0.16, ease: "easeOut" } : { type: "spring", duration: 0.26, bounce: 0 }}
              className="receipt-paid-stub mt-3 rounded-b-[1.2rem] bg-[var(--paper-soft)] p-3 shadow-[var(--surface-shadow)]"
            >
              <p className="mb-2 px-1 text-xs font-semibold uppercase text-[var(--muted)]">Lunas</p>
              <div className="space-y-2">
                {paidShares.map((share) => (
                  <LunasTearRow key={share.id} share={share} payerId={result.payer.id} paid onPaidChange={(paid) => setSharePaid(share.id, paid)} compact />
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function StepIntro({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h1 className="text-[28px] font-semibold leading-[34px] text-balance">{title}</h1>
      <p className="mt-2 text-[17px] leading-6 text-[var(--muted)] text-pretty">{body}</p>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const reactId = useId();
  const id = `${reactId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isPercent = label.includes("%");

  return (
    <label htmlFor={id} className="row">
      <span className="row-label">{label}</span>
      <input id={id} inputMode={isPercent ? "decimal" : "numeric"} pattern={isPercent ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"} enterKeyHint="done" autoComplete="off" value={value || ""} onChange={(event) => onChange(Number(event.target.value))} className="font-monoish row-input text-right" />
    </label>
  );
}

function FeeRow({ label, enabled, value, onEnabledChange, onValueChange }: { label: string; enabled: boolean; value: number; onEnabledChange: (enabled: boolean) => void; onValueChange: (value: number) => void }) {
  return (
    <div className="p-1">
      <label className="row">
        <span className="row-label">{label}</span>
        <button type="button" role="switch" aria-checked={enabled} onClick={() => onEnabledChange(!enabled)} className={`relative h-8 w-13 rounded-full p-1 transition-colors ${enabled ? "bg-[var(--accent)]" : "bg-[var(--fill-strong)]"}`}>
          <span className={`block size-6 rounded-full bg-white shadow-sm transition-transform ${enabled ? "translate-x-5" : ""}`} />
        </button>
      </label>
      {enabled ? <NumberField label={`${label} %`} value={value} onChange={onValueChange} /> : null}
    </div>
  );
}

function SummaryButton({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-[16px] bg-[var(--paper-raised)] p-3 text-left active:scale-[0.98] motion-safe:transition-transform">
      <span className="block text-xs font-medium text-[var(--muted)]">{label}</span>
      <span className="font-monoish mt-1 block text-lg font-semibold">{value}</span>
    </button>
  );
}

function ModeButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={`min-h-10 rounded-[12px] px-4 text-sm font-semibold transition-colors ${active ? "bg-[var(--paper-raised)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)]"}`}>
      {children}
    </button>
  );
}

function getInvalidReason(state: SplitState, step: StepIndex) {
  if (step === 0 && state.people.length === 0) return "Tambah nama dulu";
  if (step === 1 && state.mode === "even" && state.total <= 0) return "Isi total struk";
  if (step === 1 && state.mode === "perItem" && !state.items.some((item) => item.amount > 0)) return "Isi minimal satu harga";
  return "";
}
