"use client";

import { ChevronLeft, Plus, Trash2, Undo2 } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useIsPresent, useReducedMotion, type Variants } from "motion/react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { AssigningChips } from "@/components/craft/assigning-chips";
import { PersonChips } from "@/components/craft/add-person-flow";
import { ReceiptPrinter } from "@/components/craft/receipt-printer";
import { PrintedReceipt } from "./printed-receipt";
import { RollingNumber } from "@/components/craft/rolling-number";
import { PriceInput } from "./price-input";
import { getInvalidReason, type StepIndex } from "@/lib/flow";
import { receiptFont } from "@/lib/receipt-font";
import { calculateSplit, createId, decodeState, encodeState, initialState, restorePerson, type BillItem, type Person, type SplitMode, type SplitState } from "@/lib/split";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { waitForReceiptFont } from "@/lib/receipt-font-gate";

const storageKey = "patungan:last-state";
const stepParam = "step";
const steps = ["Siapa aja?", "Pesan apa aja?", "Pajak & service", "Struk"] as const;

type DeletedPerson = { person: Person; previous: SplitState };

function pulse(ms = 18) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

function isCompleteBill(state: SplitState) {
  return state.people.length > 0 && (state.mode === "even" ? state.total > 0 : state.items.some((item) => item.amount > 0));
}

function readStep(value: string | null): StepIndex | null {
  if (value === null) return null;
  const step = Number(value);
  return Number.isInteger(step) && step >= 0 && step <= 3 ? (step as StepIndex) : null;
}

export function PatunganApp() {
  const [state, setState] = useState(initialState);
  const [step, setStep] = useState<StepIndex>(0);
  const [direction, setDirection] = useState(1);
  const [fontStatus, setFontStatus] = useState<"loading" | "ready" | "error">("loading");
  const [printOrigin, setPrintOrigin] = useState<{ top: number; left: number; width: number }>();
  const cta = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const bottomBar = useRef<HTMLDivElement>(null);
  const currentStep = useRef<StepIndex>(0);
  const navigated = useRef(false);
  const scrollPositions = useRef([0, 0, 0, 0]);
  const restoreScroll = useRef(0);
  const [printing, setPrinting] = useState(false);
  const finishPrint = useRef<(() => void) | null>(null);
  const [personName, setPersonName] = useState("");
  const [copied, setCopied] = useState(false);
  const [printDuration, setPrintDuration] = useState(0.45);
  const [ready, setReady] = useState(false);
  const [shareError, setShareError] = useState("");
  const [deletedPerson, setDeletedPerson] = useState<DeletedPerson | null>(null);
  const reduceMotion = useReducedMotion();
  const result = useMemo(() => calculateSplit(state), [state]);
  const shareHref = useMemo(() => {
    if (!ready) return "";
    const url = new URL(window.location.href);
    url.searchParams.set("s", encodeState(state));
    url.searchParams.set(stepParam, "3");
    return url.toString();
  }, [state, ready]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = decodeState(params.get("s"));
    let fromStorage: SplitState | null = null;
    try {
      fromStorage = decodeState(window.localStorage.getItem(storageKey));
    } catch {
      // Storage can be unavailable; the URL still keeps the bill.
    }
    const nextState = fromUrl ?? fromStorage ?? initialState;
    setState(isCompleteBill(nextState) && !nextState.printedAt
      ? { ...nextState, printedAt: new Date().toISOString(), receiptId: createId("struk").toUpperCase() }
      : nextState);
    const restoredStep = readStep(params.get(stepParam)) ?? (fromUrl && isCompleteBill(nextState) ? 3 : 0);
    currentStep.current = restoredStep;
    setStep(restoredStep);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const encoded = encodeState(state);
    try {
      window.localStorage.setItem(storageKey, encoded);
    } catch {
      // Keep URL persistence when browser storage is blocked.
    }
    const url = new URL(window.location.href);
    url.searchParams.set("s", encoded);
    url.searchParams.set(stepParam, String(step));
    window.history.replaceState(null, "", url);
  }, [state, step, ready]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function updateKeyboardInset() {
      const inset = viewport!.scale === 1 ? Math.max(0, window.innerHeight - viewport!.height - viewport!.offsetTop) : 0;
      document.documentElement.style.setProperty("--keyboard-inset", `${inset}px`);
    }
    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      document.documentElement.style.removeProperty("--keyboard-inset");
    };
  }, []);

  const loadReceiptFont = useCallback(async () => {
    try {
      const family = receiptFont.style.fontFamily.split(",")[0];
      const loaded = await waitForReceiptFont(() => document.fonts.load(`16px ${family}`));
      setFontStatus(loaded ? "ready" : "error");
    } catch { setFontStatus("error"); }
  }, []);
  useEffect(() => { void loadReceiptFont(); }, [loadReceiptFont]);

  useLayoutEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--header-height", `${header.current?.offsetHeight ?? 80}px`);
      root.style.setProperty("--cta-height", `${bottomBar.current?.offsetHeight ?? 110}px`);
    });
    if (header.current) observer.observe(header.current);
    if (bottomBar.current) observer.observe(bottomBar.current);
    return () => { observer.disconnect(); root.style.removeProperty("--header-height"); root.style.removeProperty("--cta-height"); };
  }, [ready]);

  const invalidReason = getInvalidReason(state, step);
  const ctaLabel = invalidReason || (step === 3 ? (printing ? "Mencetak…" : copied ? "Link tersalin" : "Bagikan struk") : step === 2 ? "Cetak struk" : "Lanjut");

  function goTo(next: StepIndex) {
    if (next < 0 || next > 3 || next === currentStep.current) return;
    scrollPositions.current[currentStep.current] = window.scrollY;
    restoreScroll.current = next > currentStep.current ? 0 : scrollPositions.current[next];
    setDirection(next > currentStep.current ? 1 : -1);
    currentStep.current = next;
    navigated.current = true;
    setStep(next);
    setShareError("");
  }

  function nextStep() {
    if (invalidReason) return;
    if (step === 2) {
      const edge = cta.current?.getBoundingClientRect();
      setPrintOrigin(edge ? { top: edge.top, left: edge.left, width: edge.width } : undefined);
      setPrinting(true);
      setPrintDuration(state.printedAt ? 0.5 : Math.min(2, 1.2 + state.items.length * 0.08 + state.people.length * 0.1));
      setState((current) => ({ ...current, printedAt: new Date().toISOString(), receiptId: current.receiptId || createId("struk").toUpperCase() }));
    }
    if (step < 3) goTo((step + 1) as StepIndex);
    else if (printing) finishPrint.current?.();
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
    }));
    setPersonName("");
  }

  function removePerson(id: string) {
    const removed = state.people.find((person) => person.id === id);
    if (!removed) return;
    pulse();
    setDeletedPerson({ person: removed, previous: state });
    setState((current) => {
      const people = current.people.filter((person) => person.id !== id);
      return {
        ...current,
        people,
        payerId: current.payerId === id ? people[0]?.id ?? "" : current.payerId,
        items: current.items.map((item) => ({ ...item, people: item.people.filter((personId) => personId !== id) })),
      };
    });
  }

  function undoRemovePerson() {
    if (!deletedPerson) return;
    setState((current) => restorePerson(current, deletedPerson.previous, deletedPerson.person));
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
      items: [...current.items, { id: createId("item"), label: "", amount: 0, quantity: 1, people: [] }],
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
    setShareError("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "Patungan", url: shareHref });
        pulse(12);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareHref);
      setCopied(true);
      pulse(12);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setShareError("Link belum dibagikan. Salin alamat halaman dari browser.");
    }
  }

  if (!ready) return <main className="safe-page mx-auto max-w-[440px]" aria-busy="true"><p role="status" className="text-[13px] text-[var(--muted-foreground)]">Menyiapkan Patungan…</p></main>;

  return (
    <LayoutGroup id="patungan-flow">
      <main className="patungan-shell safe-page mx-auto flex min-h-dvh w-full max-w-[440px] flex-col">
        <header ref={header} className="app-header z-[var(--z-header)] sticky top-0 -mx-4 bg-white px-4 pb-3 pt-[env(safe-area-inset-top,0px)]">
          <div className="grid grid-cols-[44px_1fr_44px] items-center">
            <Button variant="ghost" size="icon" type="button" onClick={() => goTo((step - 1) as StepIndex)} disabled={step === 0} aria-label="Kembali" className="grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--foreground)] disabled:opacity-0">
              <ChevronLeft className="size-6" aria-hidden="true" />
            </Button>
            <div className="text-center">
              <p className="relative h-6 text-[17px] font-semibold leading-6">
                <AnimatePresence mode="popLayout" initial={false}><FadingLabel key={step} text={steps[step]} /></AnimatePresence>
              </p>
              <p aria-hidden={step === 3} className="font-numeric text-[13px] text-[var(--muted-foreground)]" style={{ opacity: step === 3 ? 0 : 1 }}>{Math.min(step + 1, 3)} dari 3</p>
            </div>
            <span className="block size-11" aria-hidden="true" />
          </div>
          <div className="step-progress transition-opacity duration-150 ease-[ease] mt-2 h-0.5 bg-[var(--card)]" style={{ opacity: step === 3 ? 0 : 1 }}>
            <div className="h-full origin-left bg-primary motion-safe:transition-transform motion-safe:duration-[250ms] motion-safe:ease-[var(--ease-out)]" style={{ transform: `scaleX(${Math.min(step + 1, 3) / 3})` }} />
          </div>
        </header>

        <div className="relative flex-1 overflow-x-clip">
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <StepBody scrollTop={restoreScroll.current} key={step} step={step} direction={direction} reduced={Boolean(reduceMotion)} initialNameFocus={!navigated.current && step === 0}>
              {step === 0 ? <PeopleStep state={state} personName={personName} setPersonName={setPersonName} addPerson={addPerson} removePerson={removePerson} setState={setState} deletedPerson={deletedPerson} undoRemovePerson={undoRemovePerson} reduceMotion={Boolean(reduceMotion)} /> : null}
              {step === 1 ? <OrderStep state={state} setState={setState} setMode={setMode} updateItem={updateItem} addItem={addItem} removeItem={removeItem} onContinue={nextStep} /> : null}
              {step === 2 ? <FeesStep state={state} setState={setState} onContinue={nextStep} /> : null}
              {step === 3 ? <ReceiptStep state={state} result={result} goTo={goTo} href={shareHref} duration={printDuration} origin={printOrigin} fontStatus={fontStatus} onRetryFont={loadReceiptFont} onPrintingChange={setPrinting} finishRef={finishPrint} /> : null}
            </StepBody>
          </AnimatePresence>
        </div>

        <div ref={bottomBar} className="app-bottom-bar safe-bottom-bar fixed z-[var(--z-cta)] bg-background mx-auto w-full max-w-[408px]">
          {shareError ? <p role="alert" className="mb-2 rounded-xl bg-white p-3 text-[13px] text-[var(--destructive)]">{shareError}</p> : null}
          <div className="relative min-h-[38px]">
            <AnimatePresence initial={false}>
              {step === 1 || step === 2 ? <motion.div key="running-total" className="flex items-center justify-center gap-2 whitespace-nowrap py-1.5 text-[13px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] as const }}>
                <span>Total</span><RollingNumber value={result.roundedTotal} className="text-[17px]" /><Badge variant="secondary">{state.people.length} orang</Badge>
              </motion.div> : null}
            </AnimatePresence>
          </div>
          <Button size="lg" ref={cta} type={step === 1 || step === 2 ? "submit" : "button"}
            form={step === 1 ? "order-step" : step === 2 ? "fees-step" : undefined}
            onClick={step === 1 || step === 2 ? undefined : (event) => {
              // The persistent button can become a submit control during this click.
              event.preventDefault();
              nextStep();
            }} disabled={!ready || Boolean(invalidReason)} aria-label={ctaLabel}
            className="relative h-14 w-full rounded-2xl px-5 text-[17px] font-semibold disabled:bg-border disabled:text-muted-foreground">
            <AnimatePresence mode="popLayout" initial={false}><FadingLabel key={ctaLabel} text={ctaLabel} /></AnimatePresence>
          </Button>
        </div>
      </main>
    </LayoutGroup>
  );
}

function FadingLabel({ text, ref }: { text: string; ref?: Ref<HTMLSpanElement> }) {
  const present = useIsPresent();
  return <motion.span ref={ref} aria-hidden={!present} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.11 } }} transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] as const }} className="block">{text}</motion.span>;
}

function StepBody({ scrollTop, step, direction, reduced, initialNameFocus, children, ref }: {
  scrollTop: number; step: StepIndex; direction: number; reduced: boolean; initialNameFocus: boolean; children: React.ReactNode; ref?: Ref<HTMLElement>;
}) {
  const element = useRef<HTMLElement | null>(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    if (!present) return;
    window.scrollTo({ top: scrollTop, behavior: "instant" });
    const frame = requestAnimationFrame(() => {
      const name = initialNameFocus && !("ontouchstart" in window) ? element.current?.querySelector<HTMLInputElement>("#person-name") : null;
      const heading = element.current?.querySelector<HTMLElement>("[data-step-heading]");
      (name ?? heading)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step, present, initialNameFocus, scrollTop]);
  const variants: Variants = {
    enter: (dir: number) => ({ opacity: 0, transform: reduced ? "none" : `translateX(${24 * dir}px)` }),
    visible: { opacity: 1, transform: reduced ? "none" : "translateX(0px)", transition: reduced ? { duration: 0.15, ease: [0.25, 0.1, 0.25, 1] as const } : { type: "spring", duration: 0.35, bounce: 0 } },
    exit: (dir: number) => ({ opacity: 0, transform: reduced ? "none" : `translateX(${-24 * dir}px)`, transition: reduced ? { duration: 0.15, ease: [0.25, 0.1, 0.25, 1] as const } : { type: "spring", duration: 0.25, bounce: 0 } }),
  };
  return <motion.section ref={(node) => {
    element.current = node;
    if (typeof ref === "function") ref(node); else if (ref) ref.current = node;
  }} className="flow-body relative min-h-[calc(100dvh-var(--header-height,80px)-var(--cta-height,110px)-48px)] py-5" data-step={step} data-direction={direction} inert={!present} aria-hidden={!present}
    custom={direction} variants={variants} initial="enter" animate="visible" exit="exit">{children}</motion.section>;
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
      <StepIntro title="Siapa yang ikut makan?" body="Tambah teman, lalu pilih siapa yang bayar di kasir." />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          addPerson();
        }}
      >
        <Card className="border-0 py-0 shadow-none"><CardContent className="flex min-h-14 items-center gap-3 px-4 py-2">
          <Label htmlFor="person-name" className="min-w-0 flex-1 text-[17px] font-normal">Nama teman</Label>
          <Input id="person-name" value={personName} onChange={(event) => setPersonName(event.target.value)} placeholder="Nama" autoCapitalize="words" autoComplete="off" enterKeyHint="done" className="min-w-0 flex-1 text-right text-[17px]" />
          <Button type="submit" aria-label="Tambah orang" variant="ghost" size="icon" className="text-primary">
            <Plus className="size-5" aria-hidden="true" />
          </Button>
        </CardContent></Card>
      </form>

      <PersonChips people={state.people} payerId={state.payerId} onPayerChange={(payerId) => setState((current) => ({ ...current, payerId }))} onRemove={removePerson} />

      <AnimatePresence>
        {deletedPerson ? (
          <motion.div initial={reduceMotion ? { opacity: 0 } : { opacity: 0, transform: "translateY(10px)" }} animate={{ opacity: 1, transform: reduceMotion ? "none" : "translateY(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} role="status" className="relative z-[var(--z-toast)]">
            <Card className="border-0 bg-foreground text-background shadow-none"><CardContent className="flex items-center justify-between py-2 pl-4 pr-2"><span>{deletedPerson.person.name} dihapus</span>
            <Button type="button" onClick={undoRemovePerson} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold">
              <Undo2 className="size-4" aria-hidden="true" />
              Undo
            </Button></CardContent></Card>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function OrderStep({ state, setState, setMode, updateItem, addItem, removeItem, onContinue }: {
  state: SplitState;
  setState: React.Dispatch<React.SetStateAction<SplitState>>;
  setMode: (mode: SplitMode) => void;
  updateItem: (id: string, next: Partial<BillItem>) => void;
  addItem: () => void;
  removeItem: (id: string) => void;
  onContinue: () => void;
}) {
  const [touched, setTouched] = useState<Set<string>>(() => new Set(state.items.filter((item) => item.amount > 0).map((item) => item.id)));
  return (
    <form id="order-step" className="space-y-5" onSubmit={(event) => { event.preventDefault(); onContinue(); }}>
      <StepIntro title="Apa yang dipesan?" body="Isi harga per porsi dan jumlahnya. Pilih orang yang berbagi tiap pesanan." />
      <div className="flex min-h-14 items-center gap-3 border-b border-border py-2">
        <Label htmlFor="event-name" className="flex-1 text-[17px] font-normal">Tempat / acara</Label>
        <Input id="event-name" value={state.eventName || ""} onChange={(event) => setState((current) => ({ ...current, eventName: event.target.value }))} placeholder="Opsional" className="min-w-0 flex-1 text-right text-[17px]" />
      </div>
      <ToggleGroup type="single" value={state.mode} onValueChange={(mode) => { if (mode) setMode(mode as SplitMode); }} aria-label="Mode bagi" className="w-full rounded-2xl bg-muted p-1">
        <ToggleGroupItem value="even" className="min-h-11 flex-1 data-[state=on]:bg-background">Bagi rata</ToggleGroupItem>
        <ToggleGroupItem value="perItem" className="min-h-11 flex-1 data-[state=on]:bg-background">Per item</ToggleGroupItem>
      </ToggleGroup>

      {state.mode === "even" ? (
        <Card className="border-0 py-0 shadow-none"><CardContent className="p-0">
          <NumberField label="Total struk" value={state.total} onChange={(total) => setState((current) => ({ ...current, total }))} />
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {state.items.map((item, index) => (
            <Card key={item.id} className="border-0 py-0 shadow-none"><CardContent className="p-0">
              <div className="ml-4 flex min-h-14 items-center gap-3 border-b border-border py-2 pr-4">
                <div className="min-w-0 flex-1">
                  <Label htmlFor={`item-${item.id}`} className="text-[17px] font-normal">Item {index + 1}</Label>
                  <Input id={`item-${item.id}`} value={item.label} onChange={(event) => updateItem(item.id, { label: event.target.value })} placeholder="Nama pesanan" autoCapitalize="words" autoComplete="off" spellCheck={false} enterKeyHint="next" className="mt-1 w-full bg-transparent text-[17px] font-normal" />
                </div>
                <Button type="button" aria-label={`Hapus ${item.label || `item ${index + 1}`}`} onClick={() => removeItem(item.id)} variant="ghost" size="icon" className="text-destructive">
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <NumberField onBlur={() => setTouched((current) => new Set(current).add(item.id))} label="Harga per porsi" value={item.amount} onChange={(amount) => updateItem(item.id, { amount })} />
              <NumberField label="Jumlah" value={item.quantity ?? 1} onChange={(quantity) => updateItem(item.id, { quantity })} />
              <div className="px-3 pb-3">
                <p className="mb-2 text-[13px] font-normal text-[var(--muted-foreground)]">Dibagi ke</p>
                {touched.has(item.id) && item.amount > 0 && !item.people.length ? <p className="mb-2 text-[13px] text-[var(--destructive)]">Belum ada orangnya</p> : null}
                <AssigningChips enterStagger={index === 0 && state.people.length <= 6} people={state.people} value={item.people} onChange={(people) => updateItem(item.id, { people })} />
              </div>
            </CardContent></Card>
          ))}
          <Button type="button" onClick={addItem} variant="ghost" className="min-h-12 w-full gap-2 text-[17px] text-primary">
            <Plus className="size-5" aria-hidden="true" />
            Tambah item
          </Button>
        </div>
      )}
    </form>
  );
}

function FeesStep({ state, setState, onContinue }: { state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>>; onContinue: () => void }) {
  const taxOn = state.taxPct > 0;
  const serviceOn = state.servicePct > 0;

  return (
    <form id="fees-step" className="space-y-5" onSubmit={(event) => { event.preventDefault(); onContinue(); }}>
      <StepIntro title="Ada biaya tambahan?" body="Aktifkan sesuai struk. Pajak dan service tidak dihitung kalau dimatikan." />
      <Card className="border-0 py-0 shadow-none"><CardContent className="p-0">
        <FeeRow label="Pajak / PB1" enabled={taxOn} value={state.taxPct || 10} onEnabledChange={(enabled) => setState((current) => ({ ...current, taxPct: enabled ? 10 : 0 }))} onValueChange={(taxPct) => setState((current) => ({ ...current, taxPct }))} included={Boolean(state.taxIncluded)} onIncludedChange={(taxIncluded) => setState((current) => ({ ...current, taxIncluded }))} />
        <div className="ml-4 border-b border-border" />
        <FeeRow label="Service" enabled={serviceOn} value={state.servicePct || 5} onEnabledChange={(enabled) => setState((current) => ({ ...current, servicePct: enabled ? 5 : 0 }))} onValueChange={(servicePct) => setState((current) => ({ ...current, servicePct }))} included={Boolean(state.serviceIncluded)} onIncludedChange={(serviceIncluded) => setState((current) => ({ ...current, serviceIncluded }))} />
      </CardContent></Card>
    </form>
  );
}

function ReceiptStep({ state, result, goTo, href, duration, origin, fontStatus, onRetryFont, onPrintingChange, finishRef }: {
  state: SplitState; result: ReturnType<typeof calculateSplit>; goTo: (step: StepIndex) => void;
  href: string; duration: number; origin?: { top: number; left: number; width: number };
  fontStatus: "loading" | "ready" | "error"; onRetryFont: () => void;
  onPrintingChange: (printing: boolean) => void; finishRef: React.RefObject<(() => void) | null>;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (fontStatus !== "loading") root.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true });
  }, [fontStatus]);
  return <div ref={root} className="receipt-step space-y-3" style={fontStatus === "error" ? { "--font-receipt": '"Courier New"' } as React.CSSProperties : undefined}>
    <nav className="flex justify-center gap-2" aria-label="Edit struk">
      <Button type="button" onClick={() => goTo(0)} variant="link" className="min-h-11 px-1 text-[15px] text-muted-foreground">Ubah orang</Button>
      <Button type="button" onClick={() => goTo(1)} variant="link" className="min-h-11 px-1 text-[15px] text-muted-foreground">Ubah pesanan</Button>
      <Button type="button" onClick={() => goTo(2)} variant="link" className="min-h-11 px-1 text-[15px] text-muted-foreground">Ubah biaya</Button>
    </nav>
    {fontStatus === "error" ? <div role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground">
      <span>Font struk belum termuat</span><Button variant="link" onClick={onRetryFont}>Coba lagi</Button>
    </div> : null}
    <ReceiptPrinter layout="document" origin={origin} duration={duration} ready={fontStatus !== "loading"} onPrintingChange={onPrintingChange} finishRef={finishRef}>
      <PrintedReceipt state={state} result={result} href={href} />
    </ReceiptPrinter>
  </div>;
}

function StepIntro({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h1 className="text-[32px] font-semibold leading-[1.18] tracking-[-0.025em] text-balance" data-step-heading tabIndex={-1}>{title}</h1>
      <p className="mt-2 text-[17px] leading-6 text-[var(--muted-foreground)] text-pretty">{body}</p>
    </div>
  );
}

function NumberField({ label, value, onChange, onBlur }: { label: string; value: number; onChange: (value: number) => void; onBlur?: () => void }) {
  const reactId = useId();
  const id = `${reactId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const isPercent = label.includes("%");
  const isPrice = !isPercent && label !== "Jumlah";
  const [draft, setDraft] = useState(String(value || ""));
  useEffect(() => setDraft(String(value || "")), [value]);

  return (
    <div className="ml-4 flex min-h-14 items-center gap-3 border-b border-border py-2 pr-4 last:border-0">
      <Label htmlFor={id} id={`${id}-label`} className="min-w-0 flex-1 text-[17px] font-normal">{label}</Label>
      {isPrice ? <PriceInput id={id} aria-labelledby={`${id}-label`} value={value} onChange={onChange} onBlur={onBlur} enterKeyHint="done" /> : <Input id={id} inputMode={isPercent ? "decimal" : "numeric"} pattern={isPercent ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"} enterKeyHint="done" autoComplete="off" value={draft} onBlur={() => setDraft(String(value || ""))} onChange={(event) => {
        const text = event.target.value;
        if (!(isPercent ? /^\d*[.,]?\d*$/ : /^\d*$/).test(text)) return;
        setDraft(text);
        const number = Number(text.replace(",", "."));
        if (Number.isFinite(number) && number >= 0) onChange(number);
      }} className="font-numeric min-w-0 flex-1 text-right text-[17px]" />}
    </div>
  );
}

function FeeRow({ label, enabled, value, onEnabledChange, onValueChange, included, onIncludedChange }: { label: string; enabled: boolean; value: number; onEnabledChange: (enabled: boolean) => void; onValueChange: (value: number) => void; included: boolean; onIncludedChange: (value: boolean) => void }) {
  const id = useId();
  const percentInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    if (document.activeElement !== percentInput.current) setDraft(String(value));
  }, [value, enabled]);
  return <div className="p-4">
    <div className="flex min-h-11 items-center justify-between gap-3">
      <Label htmlFor={`${id}-switch`} className="min-h-11 flex-1 text-[17px] font-normal">{label}</Label>
      <Switch id={`${id}-switch`} checked={enabled} onCheckedChange={onEnabledChange} className="shrink-0" />
    </div>
    {enabled ? <>
      <div className="my-3 flex min-h-11 items-center justify-between gap-3">
        <Label htmlFor={`${id}-percent`} className="text-[17px] font-normal">{label} (%)</Label>
        <span className="relative">
          <Input id={`${id}-percent`} ref={percentInput} inputMode="decimal" autoComplete="off" value={draft} onBlur={() => setDraft(String(value))} onChange={(event) => {
            const text = event.target.value;
            if (!/^\d*[.,]?\d*$/.test(text)) return;
            setDraft(text);
            const number = Number(text.replace(",", "."));
            if (Number.isFinite(number) && number > 0) onValueChange(number);
          }} className="h-11 w-[7ch] pr-6 text-right text-base tabular-nums" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">%</span>
        </span>
      </div>
      <ToggleGroup type="single" value={included ? "included" : "added"} onValueChange={(value) => { if (value) onIncludedChange(value === "included"); }} aria-label={`Cara hitung ${label}`} className="w-full rounded-xl bg-muted p-1">
        <ToggleGroupItem value="added" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Tambah di atas</ToggleGroupItem>
        <ToggleGroupItem value="included" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Sudah termasuk</ToggleGroupItem>
      </ToggleGroup>
    </> : null}
  </div>;
}
