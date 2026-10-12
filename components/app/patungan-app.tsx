"use client";

import { Camera, Check, ChevronLeft, Image as ImageIcon, Minus, Percent, Plus, Trash2, Wallet, X } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useIsPresent, useReducedMotion, type Variants } from "motion/react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { toast } from "sonner";
import { ReceiptPrinter } from "@/components/craft/receipt-printer";
import { RollingNumber } from "@/components/craft/rolling-number";
import { PrintedReceipt } from "./printed-receipt";
import { PriceInput } from "./price-input";
import { Toaster } from "@/components/ui/sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { avatarPair, initials } from "@/lib/avatar";
import { getInvalidReason, shouldSkipFees, type StepIndex } from "@/lib/flow";
import type { ParsedReceipt } from "@/lib/ocr/parse";
import { receiptFont } from "@/lib/receipt-font";
import { waitForReceiptFont } from "@/lib/receipt-font-gate";
import { assignEveryone, calculateSplit, createId, currency, decodeState, encodeState, initialState, restorePerson, type BillItem, type Person, type SplitState } from "@/lib/split";

const storageKey = "patungan:last-state";
const stepParam = "step";

type OcrStatus = { status: "idle" | "reading" | "failed" | "offline" | "done"; progress: number };
type Flight = { id: string; personId: string; itemId: string; phase: "from" | "to"; top: number; left: number };

function readStep(value: string | null, legacy: boolean): StepIndex | null {
  if (value === null) return null;
  const step = Number(value);
  if (!Number.isInteger(step) || step < 0) return null;
  if (legacy && step <= 3) return ([2, 3, 4, 5] as const)[step];
  return step <= 5 ? (step as StepIndex) : null;
}

function isCompleteBill(state: SplitState) {
  return state.people.length > 1 && state.items.some((item) => item.amount > 0 && item.people.length > 0);
}

function hasSavedBill(state: SplitState) {
  return state.people.length > 0 || state.items.some((item) => item.amount > 0) || Boolean(state.merchant);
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
  const scrollPositions = useRef([0, 0, 0, 0, 0, 0]);
  const restoreScroll = useRef(0);
  const [printing, setPrinting] = useState(false);
  const finishPrint = useRef<(() => void) | null>(null);
  const [personName, setPersonName] = useState("");
  const [copied, setCopied] = useState(false);
  const [printDuration, setPrintDuration] = useState(2.2);
  const [ready, setReady] = useState(false);
  const [shareError, setShareError] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [ocr, setOcr] = useState<OcrStatus>({ status: "idle", progress: 0 });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [even, setEven] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [fieldFocused, setFieldFocused] = useState(false);
  const photoUrlRef = useRef("");
  const workerRef = useRef<{ terminate: () => Promise<unknown> } | null>(null);
  const cancelled = useRef(false);
  const evenSnapshot = useRef<Map<string, string[]>>(new Map());
  const reduceMotion = useReducedMotion();
  const result = useMemo(() => calculateSplit(state), [state]);
  const shareHref = useMemo(() => {
    if (!ready) return "";
    const url = new URL(window.location.href);
    url.searchParams.set("s", encodeState(state));
    url.searchParams.set(stepParam, "5");
    url.searchParams.delete("start");
    return url.toString();
  }, [state, ready]);

  const revokePhoto = useCallback(() => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = "";
    setPhotoUrl("");
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get("s");
    const fromUrl = decodeState(encoded);
    let fromStorage: SplitState | null = null;
    try { fromStorage = decodeState(window.localStorage.getItem(storageKey)); } catch { /* Storage can be blocked. */ }
    const nextState = fromUrl ?? fromStorage ?? initialState;
    const legacy = Boolean(encoded && !encoded.startsWith("v4."));
    let restored = readStep(params.get(stepParam), legacy) ?? (encoded && isCompleteBill(nextState) ? 5 : 0);
    if (!encoded && params.get("start") === "scan") restored = 1;
    setState(isCompleteBill(nextState) && !nextState.printedAt
      ? { ...nextState, printedAt: new Date().toISOString(), receiptId: createId("struk").toUpperCase() }
      : nextState);
    setPrintDuration(nextState.printedAt ? 0.45 : 2.2);
    currentStep.current = restored;
    setStep(restored);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const encoded = encodeState(state);
    try { window.localStorage.setItem(storageKey, encoded); } catch { /* URL persistence still works. */ }
    const url = new URL(window.location.href);
    url.searchParams.set("s", encoded);
    url.searchParams.set(stepParam, String(step));
    window.history.replaceState(null, "", url);
  }, [state, step, ready]);

  useEffect(() => {
    function field(target: EventTarget | null) {
      return target instanceof HTMLElement && target.matches("input, textarea, select");
    }
    function onFocusIn(event: FocusEvent) {
      if (field(event.target)) setFieldFocused(true);
    }
    function onFocusOut() {
      window.setTimeout(() => setFieldFocused(field(document.activeElement)), 0);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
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
  useEffect(() => () => { if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current); }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--header-height", `${header.current?.offsetHeight ?? 80}px`);
      root.style.setProperty("--cta-height", `${bottomBar.current?.offsetHeight ?? (step === 0 ? 0 : 110)}px`);
    });
    if (header.current) observer.observe(header.current);
    if (bottomBar.current) observer.observe(bottomBar.current);
    return () => { observer.disconnect(); };
  }, [ready, step]);

  const invalidReason = getInvalidReason(state, step);
  const ctaLabel = invalidReason || (step === 5 ? (printing ? "Mencetak…" : copied ? "Link tersalin" : "Bagikan struk") : step === 4 ? "Cetak struk" : "Lanjut");

  function goTo(next: StepIndex) {
    if (next < 0 || next > 5 || next === currentStep.current) return;
    if (currentStep.current === 1 && next !== 1) revokePhoto();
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
    if (step === 5) {
      if (printing) finishPrint.current?.();
      else void copyLink();
      return;
    }
    const destination = (step === 3 && shouldSkipFees(state) ? 5 : step + 1) as StepIndex;
    if (destination === 5) {
      const edge = cta.current?.getBoundingClientRect();
      setPrintOrigin(edge ? { top: edge.top, left: edge.left, width: edge.width } : undefined);
      setPrintDuration(state.printedAt ? 0.45 : 2.2);
      setPrinting(true);
      setState((current) => ({ ...current, printedAt: new Date().toISOString(), receiptId: current.receiptId || createId("struk").toUpperCase() }));
    }
    goTo(destination);
  }

  function addPerson() {
    const name = personName.trim();
    if (!name) return;
    const person = { id: createId(name), name };
    setState((current) => ({ ...current, people: [...current.people, person], payerId: current.payerId || person.id }));
    setPersonName("");
  }

  function removePerson(id: string) {
    const removed = state.people.find((person) => person.id === id);
    if (!removed) return;
    const previous = state;
    setState((current) => {
      const people = current.people.filter((person) => person.id !== id);
      return {
        ...current,
        people,
        payerId: current.payerId === id ? people[0]?.id ?? "" : current.payerId,
        items: current.items.map((item) => ({ ...item, people: item.people.filter((personId) => personId !== id) })),
      };
    });
    toast(`${removed.name} dihapus`, { action: { label: "Undo", onClick: () => setState((current) => restorePerson(current, previous, removed)) } });
  }

  function updateItem(id: string, next: Partial<BillItem>) {
    setState((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? { ...item, ...next } : item)) }));
  }

  function addItem() {
    setState((current) => ({ ...current, items: [...current.items, { id: createId("item"), label: "", amount: 0, quantity: 1, people: [] }] }));
  }

  function removeItem(id: string) {
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
    setEditingId(null);
  }

  function startManual() {
    setOcr({ status: "idle", progress: 0 });
    setState((current) => (current.items.length ? current : { ...current, items: [{ id: createId("item"), label: "", amount: 0, quantity: 1, people: [] }] }));
    if (step !== 1) goTo(1);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (currentStep.current === 0) goTo(1);
    revokePhoto();
    const url = URL.createObjectURL(file);
    photoUrlRef.current = url;
    setPhotoUrl(url);
    setWarnings([]);
    cancelled.current = false;
    setOcr({ status: "reading", progress: 0 });
    try {
      if (typeof WebAssembly === "undefined" || typeof Worker === "undefined") throw new Error("unsupported");
      const { tesseractCached } = await import("@/lib/ocr/recognize");
      if (!navigator.onLine && !(await tesseractCached())) {
        setOcr({ status: "offline", progress: 0 });
        return;
      }
      const { recognizeReceipt } = await import("@/lib/ocr/recognize");
      const parsed = await recognizeReceipt(file, {
        onProgress: (progress) => { if (!cancelled.current) setOcr({ status: "reading", progress }); },
        isCancelled: () => cancelled.current,
        onWorker: (worker) => { workerRef.current = worker; },
      });
      if (cancelled.current) return;
      applyParsed(parsed);
    } catch (error) {
      if (cancelled.current || (error instanceof DOMException && error.name === "AbortError")) return;
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      setOcr({ status: offline ? "offline" : "failed", progress: 0 });
    }
  }

  function cancelScan() {
    cancelled.current = true;
    void workerRef.current?.terminate();
    workerRef.current = null;
    setOcr({ status: "idle", progress: 0 });
  }

  function applyParsed(parsed: ParsedReceipt) {
    if (!parsed.items.length) {
      setOcr({ status: "failed", progress: 0 });
      setWarnings(parsed.warnings);
      return;
    }
    const itemSum = parsed.items.reduce((sum, item) => sum + item.qty * item.unit, 0);
    const net = Math.max(1, itemSum - (parsed.discount ?? 0));
    const taxPct = parsed.tax?.pct ?? (parsed.tax?.amount ? Math.round((parsed.tax.amount / net) * 1000) / 10 : 0);
    const servicePct = parsed.service?.pct ?? (parsed.service?.amount ? Math.round((parsed.service.amount / net) * 1000) / 10 : 0);
    setWarnings(parsed.warnings);
    setState((current) => ({
      ...current,
      merchant: parsed.merchant ?? current.merchant,
      date: parsed.date ?? current.date,
      eventName: parsed.merchant ?? current.eventName,
      discount: parsed.discount ?? 0,
      taxPct,
      servicePct,
      taxIncluded: Boolean(parsed.taxIncluded),
      serviceIncluded: Boolean(parsed.serviceIncluded),
      taxDetected: Boolean(parsed.tax || parsed.taxIncluded),
      serviceDetected: Boolean(parsed.service || parsed.serviceIncluded),
      items: parsed.items.map((item) => ({
        id: createId(item.label || "item"),
        label: item.label,
        amount: item.unit,
        quantity: item.qty,
        people: [],
        confidence: item.confidence,
      })),
    }));
    setOcr({ status: "done", progress: 1 });
  }

  function toggleEven(on: boolean) {
    if (on) {
      evenSnapshot.current = new Map(state.items.map((item) => [item.id, [...item.people]]));
      setState((current) => assignEveryone(current));
      setSelectedItems([]);
    } else {
      setState((current) => ({
        ...current,
        items: current.items.map((item) => ({ ...item, people: evenSnapshot.current.get(item.id) ?? item.people })),
      }));
    }
    setEven(on);
  }

  function toggleAssignee(personId: string, rect?: DOMRect) {
    if (even || !selectedItems.length) return;
    const adding = selectedItems.some((itemId) => {
      const item = state.items.find((entry) => entry.id === itemId);
      return item && !item.people.includes(personId);
    });
    if (adding && rect && !reduceMotion && selectedItems.length <= 6) {
      const nextFlights = selectedItems.map((itemId) => ({ id: `${personId}-${itemId}`, personId, itemId, phase: "from" as const, top: rect.top, left: rect.left }));
      setFlights(nextFlights);
      requestAnimationFrame(() => setFlights((current) => current.map((flight) => ({ ...flight, phase: "to" }))));
      window.setTimeout(() => setFlights([]), 420);
    }
    setState((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (!selectedItems.includes(item.id)) return item;
        const has = item.people.includes(personId);
        if (adding) return has ? item : { ...item, people: [...item.people, personId] };
        return { ...item, people: item.people.filter((id) => id !== personId) };
      }),
    }));
  }

  async function copyLink() {
    setShareError("");
    if (navigator.share) {
      try { await navigator.share({ title: "Patungan", text: "Struk patungan", url: shareHref }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(shareHref);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setShareError("Link belum dibagikan. Salin alamat halaman dari browser.");
    }
  }

  if (!ready) return <main className="safe-page mx-auto max-w-[440px]" aria-busy="true"><p role="status" className="text-[13px] text-muted-foreground">Menyiapkan Patungan…</p></main>;
  const editing = state.items.find((item) => item.id === editingId) ?? null;

  return (
    <LayoutGroup id="patungan-flow">
      <Toaster position="top-center" />
      <main className={`safe-page mx-auto flex min-h-dvh w-full max-w-[440px] flex-col ${step === 0 ? "pb-8" : "patungan-shell"}`}>
        <header ref={header} className="app-header sticky top-0 z-[var(--z-header)] -mx-4 bg-background px-4 pb-3 pt-[env(safe-area-inset-top,0px)]">
          <div className="grid grid-cols-[44px_1fr_44px] items-center">
            <Button variant="ghost" size="icon" type="button" onClick={() => goTo((step - 1) as StepIndex)} disabled={step === 0} aria-label="Kembali">
              <ChevronLeft className="size-6" aria-hidden="true" />
            </Button>
            <div className="flex justify-center gap-2" role="img" aria-label={`Langkah ${Math.min(step + 1, 5)} dari 5`}>
              {[0, 1, 2, 3, 4].map((index) => {
                const filled = step === 5 || index <= step;
                return <span key={index} className={`rounded-full ${index === step && step < 5 ? "size-2" : "size-1.5"} ${filled ? "bg-primary" : "bg-border"}`} />;
              })}
            </div>
            <span className="block size-11" aria-hidden="true" />
          </div>
        </header>

        <div className="relative flex-1 overflow-x-clip">
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <StepBody scrollTop={restoreScroll.current} key={step} step={step} direction={direction} reduced={Boolean(reduceMotion)}>
              {step === 0 ? <StartStep state={state} total={result.roundedTotal} onPhoto={(file) => void onPhoto(file)} onManual={startManual} onResume={() => goTo(state.items.some((item) => item.amount > 0) ? 1 : 2)} /> : null}
              {step === 1 ? <ScanStep state={state} setState={setState} ocr={ocr} warnings={warnings} photoUrl={photoUrl} onPhoto={(file) => void onPhoto(file)} onCancel={cancelScan} onManual={startManual} onEdit={setEditingId} onAdd={addItem} onOpenPhoto={() => setPhotoOpen(true)} /> : null}
              {step === 2 ? <PeopleStep state={state} personName={personName} setPersonName={setPersonName} addPerson={addPerson} removePerson={removePerson} setPayer={(payerId) => setState((current) => ({ ...current, payerId }))} reduced={Boolean(reduceMotion)} /> : null}
              {step === 3 ? <AssignStep state={state} selected={selectedItems} setSelected={setSelectedItems} even={even} onEven={toggleEven} onAvatar={toggleAssignee} flights={flights} reduced={Boolean(reduceMotion)} /> : null}
              {step === 4 ? <FeesStep state={state} setState={setState} /> : null}
              {step === 5 ? <ReceiptStep state={state} result={result} href={shareHref} duration={printDuration} origin={printOrigin} fontStatus={fontStatus} onRetryFont={loadReceiptFont} onPrintingChange={setPrinting} finishRef={finishPrint} goTo={goTo} /> : null}
            </StepBody>
          </AnimatePresence>
        </div>

        {step > 0 ? <div ref={bottomBar} data-parked={Boolean(editing) || photoOpen || fieldFocused} inert={Boolean(editing) || photoOpen || fieldFocused} className="app-bottom-bar safe-bottom-bar fixed z-[var(--z-cta)] mx-auto w-full max-w-[408px] bg-background">
          {shareError ? <p role="alert" className="mb-2 rounded-xl bg-white p-3 text-[13px] text-destructive">{shareError}</p> : null}
          {step === 3 || step === 4 ? <p className="flex items-center justify-center gap-2 py-1.5 text-[13px] tabular-nums">Total <RollingNumber value={result.roundedTotal} className="text-[17px]" /> · {state.people.length} orang</p> : null}
          <Button size="lg" ref={cta} type="button" onClick={nextStep} disabled={Boolean(invalidReason)} aria-label={ctaLabel} className="relative h-14 w-full rounded-2xl px-5 text-[17px] font-semibold">
            <AnimatePresence mode="popLayout" initial={false}><FadingLabel key={ctaLabel} text={ctaLabel} /></AnimatePresence>
          </Button>
        </div> : null}
      </main>

      <Sheet open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditingId(null); }}>
        <SheetContent side="bottom" showCloseButton={false} className="rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {editing ? <ItemSheet item={editing} onChange={(next) => updateItem(editing.id, next)} onDelete={() => removeItem(editing.id)} /> : null}
        </SheetContent>
      </Sheet>
      <Sheet open={photoOpen} onOpenChange={setPhotoOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-background px-4 pt-3 pb-1">
            <SheetTitle>Foto bon</SheetTitle>
            <SheetClose className="grid size-11 shrink-0 place-items-center rounded-full outline-none"><X className="size-4" aria-hidden="true" /><span className="sr-only">Tutup</span></SheetClose>
          </div>
          {photoUrl ? <img src={photoUrl} alt="Foto bon untuk dibandingkan dengan item" className="max-h-[70dvh] w-full object-contain" style={{ touchAction: "pinch-zoom" }} /> : null}
        </SheetContent>
      </Sheet>
    </LayoutGroup>
  );
}

function FadingLabel({ text, ref }: { text: string; ref?: Ref<HTMLSpanElement> }) {
  const present = useIsPresent();
  return <motion.span ref={ref} aria-hidden={!present} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.11 } }} transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }} className="block">{text}</motion.span>;
}

function StepBody({ scrollTop, step, direction, reduced, children, ref }: {
  scrollTop: number; step: StepIndex; direction: number; reduced: boolean; children: React.ReactNode; ref?: Ref<HTMLElement>;
}) {
  const element = useRef<HTMLElement | null>(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    if (!present) return;
    window.scrollTo({ top: scrollTop, behavior: "instant" });
    const frame = requestAnimationFrame(() => element.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [step, present, scrollTop]);
  const variants: Variants = {
    enter: (dir: number) => ({ opacity: 0, transform: reduced ? "none" : `translateX(${24 * dir}px)` }),
    visible: { opacity: 1, transform: reduced ? "none" : "translateX(0px)", transition: reduced ? { duration: 0.15, ease: [0.23, 1, 0.32, 1] } : { type: "spring", duration: 0.35, bounce: 0 } },
    exit: (dir: number) => ({ opacity: 0, transform: reduced ? "none" : `translateX(${-24 * dir}px)`, transition: reduced ? { duration: 0.15, ease: [0.23, 1, 0.32, 1] } : { type: "spring", duration: 0.25, bounce: 0 } }),
  };
  return <motion.section ref={(node) => { element.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; }} className="flow-body relative min-h-[calc(100dvh-var(--header-height,80px)-var(--cta-height,110px)-48px)] py-5" data-step={step} data-direction={direction} inert={!present} aria-hidden={!present} custom={direction} variants={variants} initial="enter" animate="visible" exit="exit">{children}</motion.section>;
}

function StartStep({ state, total, onPhoto, onManual, onResume }: { state: SplitState; total: number; onPhoto: (file: File | undefined) => void; onManual: () => void; onResume: () => void }) {
  return <div className="space-y-6">
    <div className="pt-2 text-center">
      <ScanIllustration />
      <h1 className="mt-4 text-[32px] font-semibold tracking-[-0.03em]" data-step-heading tabIndex={-1}>Patungan</h1>
      <p className="mt-2 text-[17px] text-muted-foreground">Foto bonnya, kami hitung bagiannya.</p>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <PhotoTile label="Ambil Foto" icon={<Camera aria-hidden="true" />} capture onPhoto={onPhoto} />
      <PhotoTile label="Pilih Foto" icon={<ImageIcon aria-hidden="true" />} onPhoto={onPhoto} />
    </div>
    <div className="text-center"><Button variant="link" type="button" onClick={onManual}>Isi manual</Button></div>
    {hasSavedBill(state) ? <Card><CardContent className="space-y-2 px-4">
      <p className="font-semibold">Lanjutkan tagihan terakhir</p>
      <p>{state.merchant || state.eventName || "Tanpa nama"}</p>
      <p className="tabular-nums">{currency.format(total)}{state.date ? ` · ${state.date}` : ""}</p>
      <Button type="button" variant="outline" onClick={onResume}>Lanjutkan</Button>
    </CardContent></Card> : null}
    <p className="text-center text-[13px] text-muted-foreground">Foto diproses di HP kamu, tidak diunggah.</p>
  </div>;
}

function PhotoTile({ label, icon, capture, onPhoto }: { label: string; icon: React.ReactNode; capture?: boolean; onPhoto: (file: File | undefined) => void }) {
  return <Button variant="outline" size="lg" asChild className="h-auto min-h-24 flex-col gap-2 whitespace-normal">
    <label>
      {icon}
      {label}
      <input className="sr-only" type="file" accept="image/*" capture={capture ? "environment" : undefined} onChange={(event) => { onPhoto(event.target.files?.[0]); event.target.value = ""; }} />
    </label>
  </Button>;
}

function ScanIllustration() {
  return <svg viewBox="0 0 160 180" className="mx-auto h-40 w-36" aria-hidden="true">
    <rect x="46" y="18" width="68" height="128" rx="12" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <rect x="58" y="48" width="44" height="62" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M66 62h28M66 74h20M66 86h28" stroke="currentColor" strokeWidth="1.5" />
    <path d="M40 40h16M40 40v16M120 40h-16M120 40v16M40 124v16h16M120 124v16h-16" fill="none" stroke="var(--primary)" strokeWidth="1.5" />
  </svg>;
}

function ScanStep({ state, setState, ocr, warnings, photoUrl, onPhoto, onCancel, onManual, onEdit, onAdd, onOpenPhoto }: {
  state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>>; ocr: OcrStatus; warnings: string[]; photoUrl: string;
  onPhoto: (file: File | undefined) => void; onCancel: () => void; onManual: () => void; onEdit: (id: string) => void; onAdd: () => void; onOpenPhoto: () => void;
}) {
  const retry = useRef<HTMLInputElement>(null);
  return <div className="space-y-4">
    <div>
      <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Item di bon</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">Hasil pemindaian bisa dikoreksi manual.</p>
    </div>
    <div className="grid gap-3">
      <div><Label htmlFor="merchant">Tempat</Label><Input id="merchant" value={state.merchant || ""} onChange={(event) => setState((current) => ({ ...current, merchant: event.target.value, eventName: event.target.value }))} placeholder="Nama tempat" className="mt-1" /></div>
      <div><Label htmlFor="bill-date">Tanggal</Label><Input id="bill-date" value={state.date || ""} onChange={(event) => setState((current) => ({ ...current, date: event.target.value }))} placeholder="10/01/2020" className="mt-1" /></div>
    </div>
    {photoUrl ? <button type="button" onClick={onOpenPhoto} className="block"><img src={photoUrl} alt="Foto bon" className="h-16 w-16 rounded-lg object-cover" /></button> : null}
    {ocr.status === "reading" ? <div className="space-y-3" role="status">
      <p>Membaca bon… {Math.round(ocr.progress * 100)}%</p>
      <Progress value={Math.round(ocr.progress * 100)} />
      <div className="flex gap-2"><Button type="button" variant="outline" onClick={onCancel}>Batal</Button><Button type="button" variant="link" onClick={onManual}>Isi manual</Button></div>
      <Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" />
    </div> : null}
    {ocr.status === "failed" ? <div role="alert" className="space-y-3">
      <p>Bonnya belum kebaca. Isi manual aja, atau coba foto lagi dengan cahaya terang.</p>
      <div className="flex gap-2"><Button type="button" onClick={onManual}>Isi manual</Button><Button type="button" variant="outline" onClick={() => retry.current?.click()}>Foto ulang</Button></div>
    </div> : null}
    {ocr.status === "offline" ? <div role="alert" className="space-y-3">
      <p>Pindai butuh internet sekali untuk unduh pembaca bon.</p>
      <Button type="button" onClick={onManual}>Isi manual</Button>
    </div> : null}
    <input ref={retry} className="sr-only" type="file" accept="image/*" onChange={(event) => { onPhoto(event.target.files?.[0]); event.target.value = ""; }} />
    {warnings.map((warning) => <p role="status" key={warning} className="text-[13px]">{warning}</p>)}
    {(state.taxDetected || state.serviceDetected) ? <div className="flex gap-2">{state.taxDetected ? <Badge>Terdeteksi</Badge> : null}{state.serviceDetected ? <Badge variant="secondary">Service terdeteksi</Badge> : null}</div> : null}
    {ocr.status === "reading" ? null : <div className="space-y-3">
      {state.items.map((item) => {
        const low = (item.confidence ?? 100) < 70;
        const qty = item.quantity ?? 1;
        return <Card key={item.id} className={`py-0 shadow-none ${low ? "border-l-4 border-l-[oklch(0.72_0.14_75)]" : ""}`}>
          <button type="button" className="w-full px-4 py-3 text-left" onClick={() => onEdit(item.id)}>
            <span className="block text-[17px]">{item.label || "Item baru"}</span>
            <span className="mt-1 block text-[13px] tabular-nums text-muted-foreground">{currency.format(item.amount)} × {qty} = {currency.format(item.amount * qty)}</span>
            {low ? <span className="mt-1 block text-[13px]">Cek lagi</span> : null}
          </button>
        </Card>;
      })}
      <Card className="py-0 shadow-none"><CardContent className="flex items-center justify-between gap-3 px-4 py-3">
        <Label htmlFor="discount">Diskon</Label>
        <span className="text-[oklch(0.42_0.12_145)] tabular-nums">-{currency.format(state.discount ?? 0)}</span>
      </CardContent>
      <div className="px-4 pb-3"><PriceInput id="discount" aria-label="Diskon" value={state.discount ?? 0} onChange={(discount) => setState((current) => ({ ...current, discount }))} /></div></Card>
      <Button type="button" variant="ghost" onClick={onAdd} className="min-h-12 w-full text-primary"><Plus aria-hidden="true" /> Tambah item</Button>
    </div>}
  </div>;
}

function ItemSheet({ item, onChange, onDelete }: { item: BillItem; onChange: (next: Partial<BillItem>) => void; onDelete: () => void }) {
  const qty = item.quantity ?? 1;
  return <div className="space-y-4 px-4">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-background pt-3 pb-1">
      <SheetTitle className="text-[17px]">Edit item</SheetTitle>
      <SheetClose className="grid size-11 shrink-0 place-items-center rounded-full outline-none"><X className="size-4" aria-hidden="true" /><span className="sr-only">Tutup</span></SheetClose>
    </div>
    <div><Label htmlFor="line-label">Nama</Label><Input id="line-label" name="line-label" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" value={item.label} onChange={(event) => onChange({ label: event.target.value })} className="mt-1" /></div>
    <div><Label htmlFor="line-price">Harga satuan</Label><div className="mt-1"><PriceInput id="line-price" name="line-price" autoComplete="off" value={item.amount} onChange={(amount) => onChange({ amount })} /></div></div>
    <div>
      <Label htmlFor="line-qty">Jumlah</Label>
      <div className="mt-1 flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Kurangi jumlah" onClick={() => onChange({ quantity: Math.max(1, qty - 1) })}><Minus aria-hidden="true" /></Button>
        <Input id="line-qty" name="line-qty" autoComplete="off" inputMode="numeric" value={String(qty)} onChange={(event) => { const quantity = Number(event.target.value); if (Number.isSafeInteger(quantity) && quantity > 0) onChange({ quantity }); }} className="w-20 text-center tabular-nums" />
        <Button type="button" variant="outline" size="icon" aria-label="Tambah jumlah" onClick={() => onChange({ quantity: qty + 1 })}><Plus aria-hidden="true" /></Button>
      </div>
    </div>
    <Button type="button" variant="ghost" className="h-11 px-3 text-destructive" onClick={onDelete}>Hapus item</Button>
  </div>;
}

function PeopleStep({ state, personName, setPersonName, addPerson, removePerson, setPayer, reduced }: {
  state: SplitState; personName: string; setPersonName: (value: string) => void; addPerson: () => void; removePerson: (id: string) => void; setPayer: (id: string) => void; reduced: boolean;
}) {
  const ease = [0.23, 1, 0.32, 1] as const;
  return <div className="space-y-5">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Teman</h1>
    <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); addPerson(); }}>
      <div className="min-w-0 flex-1"><Label htmlFor="teman-label">Nama teman</Label><Input id="teman-label" name="teman-label" value={personName} onChange={(event) => setPersonName(event.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="done" className="mt-1" /></div>
      <Button type="submit" aria-label="Tambah teman"><Plus aria-hidden="true" /></Button>
    </form>
    <ul className="divide-y divide-border">
      <AnimatePresence initial={false}>
        {state.people.map((person) => {
          const payer = state.payerId === person.id;
          return <motion.li key={person.id} className="overflow-hidden" initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={reduced ? { opacity: 1 } : { opacity: 1, height: "auto" }} exit={reduced ? { opacity: 0, transition: { duration: 0.15, ease } } : { opacity: 0, height: 0, transition: { duration: 0.15, ease } }} transition={{ duration: 0.2, ease }}>
            <div className="flex items-center gap-3 py-2">
              <PersonFace name={person.name} className="size-12" />
              <span className="min-w-0 flex-1 break-words text-[17px]">{person.name}{payer ? <Badge className="ml-2 align-middle">Yang bayar</Badge> : null}</span>
              <Button type="button" size="icon" variant={payer ? "default" : "ghost"} aria-pressed={payer} aria-label={payer ? `${person.name} yang bayar` : `Jadikan ${person.name} yang bayar`} onClick={() => setPayer(person.id)}><Wallet className="size-5" aria-hidden="true" /></Button>
              <Button type="button" size="icon" variant="ghost" aria-label={`Hapus ${person.name}`} onClick={() => removePerson(person.id)}><Trash2 className="size-5" aria-hidden="true" /></Button>
            </div>
          </motion.li>;
        })}
      </AnimatePresence>
    </ul>
  </div>;
}

function AssignStep({ state, selected, setSelected, even, onEven, onAvatar, flights, reduced }: {
  state: SplitState; selected: string[]; setSelected: React.Dispatch<React.SetStateAction<string[]>>; even: boolean; onEven: (on: boolean) => void;
  onAvatar: (personId: string, rect?: DOMRect) => void; flights: Flight[]; reduced: boolean;
}) {
  const suppress = useRef(false);
  return <div className="space-y-4">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Siapa makan apa</h1>
    <div className="sticky top-[var(--header-height,80px)] z-[6] -mx-1 bg-background px-1 pb-3 pt-1">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 gap-3 overflow-x-auto">
          {state.people.map((person) => <button key={person.id} type="button" disabled={even} aria-label={`Bagi ke ${person.name}`} onClick={(event) => onAvatar(person.id, event.currentTarget.getBoundingClientRect())} className="w-12 shrink-0 text-center disabled:opacity-50">
            <PersonFace name={person.name} className="mx-auto size-12" />
            <span className="mt-1 block truncate text-[13px]">{person.name}</span>
          </button>)}
        </div>
        <Toggle pressed={even} onPressedChange={onEven} aria-label="Bagi Rata" className="shrink-0"><Percent aria-hidden="true" /> Bagi Rata</Toggle>
      </div>
      {even ? <p className="mt-2 text-[13px] text-muted-foreground">Matikan Bagi Rata untuk atur per item</p> : null}
    </div>
    {state.items.filter((item) => item.amount > 0 || item.label).map((item) => {
      const on = selected.includes(item.id);
      const qty = item.quantity ?? 1;
      const shared = item.people.length > 1 ? Math.floor(item.amount * qty / item.people.length) : 0;
      return <Card key={item.id} className={`py-0 shadow-none ${on ? "bg-accent" : ""}`}>
        <button type="button" aria-pressed={on} className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => { if (suppress.current) { suppress.current = false; return; } setSelected((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]); }}
          onPointerDown={() => { const timer = window.setTimeout(() => { suppress.current = true; setSelected([item.id]); }, 450); const clear = () => window.clearTimeout(timer); window.addEventListener("pointerup", clear, { once: true }); window.addEventListener("pointercancel", clear, { once: true }); }}>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px]">{item.label || "Item"}</span>
            <span className="block text-[13px] tabular-nums text-muted-foreground">{currency.format(item.amount)} × {qty} = {currency.format(item.amount * qty)}</span>
            <span className="mt-2 flex items-center gap-2">{even ? <span className="text-[13px]">Semua</span> : <AvatarStack people={state.people.filter((person) => item.people.includes(person.id))} flights={flights.filter((flight) => flight.itemId === item.id && flight.phase === "to")} />}{shared > 0 && !even ? <span className="text-[13px] tabular-nums">{currency.format(shared)}/orang</span> : null}</span>
          </span>
          {on ? <Check className="size-5 text-primary" aria-hidden="true" /> : null}
        </button>
      </Card>;
    })}
    {flights.filter((flight) => flight.phase === "from").map((flight) => {
      const person = state.people.find((entry) => entry.id === flight.personId);
      if (!person || reduced) return null;
      const pair = avatarPair(person.name);
      return <motion.span key={flight.id} layoutId={flight.id} className="pointer-events-none fixed z-[var(--z-toast)] flex size-5 items-center justify-center rounded-full text-[10px] font-semibold" style={{ top: flight.top, left: flight.left, background: pair.bg, color: pair.ink }} transition={{ type: "spring", duration: 0.35, bounce: 0 }}>{initials(person.name)}</motion.span>;
    })}
  </div>;
}

function AvatarStack({ people, flights }: { people: Person[]; flights: Flight[] }) {
  const shown = people.slice(0, 4);
  return <span className="flex items-center">
    {shown.map((person) => <PersonFace key={person.id} name={person.name} className="size-5 text-[10px] ring-2 ring-background" />)}
    {flights.map((flight) => {
      const person = people.find((entry) => entry.id === flight.personId) ?? { id: flight.personId, name: "" };
      const pair = avatarPair(person.name);
      return <motion.span key={flight.id} layoutId={flight.id} className="flex size-5 items-center justify-center rounded-full text-[10px] font-semibold ring-2 ring-background" style={{ background: pair.bg, color: pair.ink }}>{initials(person.name)}</motion.span>;
    })}
    {people.length > 4 ? <span className="ml-1 text-[13px] tabular-nums">+{people.length - 4}</span> : null}
  </span>;
}

function FeesStep({ state, setState }: { state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>> }) {
  return <div className="space-y-5">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Pajak & service</h1>
    <Card className="py-0 shadow-none"><CardContent className="space-y-4 p-4">
      <FeeRow label="Pajak / PB1" enabled={state.taxPct > 0 || Boolean(state.taxDetected)} detected={Boolean(state.taxDetected)} value={state.taxPct} included={Boolean(state.taxIncluded)} onEnabled={(enabled) => setState((current) => ({ ...current, taxPct: enabled ? current.taxPct || 10 : 0, taxDetected: enabled ? current.taxDetected : false }))} onValue={(taxPct) => setState((current) => ({ ...current, taxPct }))} onIncluded={(taxIncluded) => setState((current) => ({ ...current, taxIncluded }))} />
      <FeeRow label="Service" enabled={state.servicePct > 0 || Boolean(state.serviceDetected)} detected={Boolean(state.serviceDetected)} value={state.servicePct} included={Boolean(state.serviceIncluded)} onEnabled={(enabled) => setState((current) => ({ ...current, servicePct: enabled ? current.servicePct || 5 : 0, serviceDetected: enabled ? current.serviceDetected : false }))} onValue={(servicePct) => setState((current) => ({ ...current, servicePct }))} onIncluded={(serviceIncluded) => setState((current) => ({ ...current, serviceIncluded }))} />
      <div><Label htmlFor="fee-discount">Diskon</Label><div className="mt-1"><PriceInput id="fee-discount" aria-label="Diskon" value={state.discount ?? 0} onChange={(discount) => setState((current) => ({ ...current, discount }))} /></div></div>
    </CardContent></Card>
  </div>;
}

function FeeRow({ label, enabled, detected, value, included, onEnabled, onValue, onIncluded }: {
  label: string; enabled: boolean; detected: boolean; value: number; included: boolean; onEnabled: (enabled: boolean) => void; onValue: (value: number) => void; onIncluded: (included: boolean) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value ? String(value) : "");
  useEffect(() => { if (document.activeElement !== input.current) setDraft(value ? String(value) : ""); }, [value, enabled]);
  return <div className="space-y-3">
    <div className="flex min-h-11 items-center gap-3">
      <Label htmlFor={`${id}-switch`} className="flex-1 text-[17px]">{label}</Label>
      {detected ? <Badge>Terdeteksi</Badge> : null}
      <Switch id={`${id}-switch`} checked={enabled} onCheckedChange={onEnabled} />
    </div>
    {enabled ? <>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`${id}-percent`}>{label} (%)</Label>
        <span className="relative">
          <Input id={`${id}-percent`} ref={input} inputMode="decimal" value={draft} onChange={(event) => {
            const text = event.target.value;
            if (!/^\d*[.,]?\d*$/.test(text)) return;
            setDraft(text);
            const number = Number(text.replace(",", "."));
            if (Number.isFinite(number) && number >= 0) onValue(number);
          }} className="h-11 w-[7ch] pr-7 text-right text-base tabular-nums" />
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">%</span>
        </span>
      </div>
      <ToggleGroup type="single" value={included ? "included" : "added"} onValueChange={(next) => { if (next) onIncluded(next === "included"); }} aria-label={`Cara hitung ${label}`} className="w-full rounded-xl bg-muted p-1">
        <ToggleGroupItem value="added" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Tambah di atas</ToggleGroupItem>
        <ToggleGroupItem value="included" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Sudah termasuk</ToggleGroupItem>
      </ToggleGroup>
    </> : null}
  </div>;
}

function ReceiptStep({ state, result, href, duration, origin, fontStatus, onRetryFont, onPrintingChange, finishRef, goTo }: {
  state: SplitState; result: ReturnType<typeof calculateSplit>; href: string; duration: number; origin?: { top: number; left: number; width: number };
  fontStatus: "loading" | "ready" | "error"; onRetryFont: () => void; onPrintingChange: (printing: boolean) => void; finishRef: React.RefObject<(() => void) | null>; goTo: (step: StepIndex) => void;
}) {
  return <div className="receipt-step space-y-3" style={fontStatus === "error" ? { "--font-receipt": '"Courier New"' } as React.CSSProperties : undefined}>
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Struk</h1>
    {fontStatus === "error" ? <div role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground"><span>Font struk belum termuat</span><Button variant="link" type="button" onClick={onRetryFont}>Coba lagi</Button></div> : null}
    <Card className="border bg-background py-3 shadow-none"><CardContent className="px-2"><ReceiptPrinter layout="document" origin={origin} duration={duration} ready={fontStatus !== "loading"} onPrintingChange={onPrintingChange} finishRef={finishRef}><PrintedReceipt state={state} result={result} href={href} /></ReceiptPrinter></CardContent></Card>
    <div className="flex flex-wrap justify-center gap-2">
      <Button type="button" variant="ghost" onClick={() => goTo(1)}>Ubah item</Button>
      <Button type="button" variant="ghost" onClick={() => goTo(2)}>Ubah teman</Button>
      <Button type="button" variant="ghost" onClick={() => goTo(4)}>Ubah biaya</Button>
    </div>
  </div>;
}

function PersonFace({ name, className = "" }: { name: string; className?: string }) {
  const pair = avatarPair(name);
  return <Avatar className={className}><AvatarFallback className="text-[13px] font-semibold" style={{ background: pair.bg, color: pair.ink }}>{initials(name)}</AvatarFallback></Avatar>;
}
