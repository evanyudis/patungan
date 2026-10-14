"use client";

import { Check, ChevronLeft, Minus, Percent, Plus, RotateCcw, Trash2, Wallet, X } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useIsPresent, useMotionValue, useReducedMotion, type MotionValue, type Variants } from "motion/react";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { billStatus, billsKey, flowVersion, hasBillContent, legacyBillKey, loadBills, ongoingBill, recentBills, stepLabel, upsertBill, type BillRecord } from "@/lib/bills";
import { withoutRow } from "@/lib/entry";
import { ItemEditor, ItemTotals } from "./item-editor";
import { TransferStep } from "./transfer-step";
import { OcrMeter } from "./ocr-meter";
import { PriceInput } from "./price-input";
import { Toaster } from "@/components/ui/sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { prefetchReader } from "@/lib/ocr/prefetch";
import { identityMap, initials, type Identity } from "@/lib/avatar";
import { getInvalidReason, nextDestination, previousStep, type StepIndex } from "@/lib/flow";
import type { ParsedReceipt } from "@/lib/ocr/parse";
import { receiptFont } from "@/lib/receipt-font";
import { waitForReceiptFont } from "@/lib/receipt-font-gate";
import { assignEveryone, assignItemEveryone, calculateSplit, createId, currency, decodeState, encodeState, initialState, itemHolders, personSubtotal, personUnits, releasePerson, restorePerson, setPersonUnits, togglePerson, type BillItem, type Person, type SplitState } from "@/lib/split";
import { commitDestination, destinationError, lastDestinationsKey } from "@/lib/transfer";

const ReceiptStep = dynamic(() => import("./receipt-step").then((mod) => mod.ReceiptStep), { ssr: false });

const stepParam = "step";

function buzz() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate?.(8);
}

type OcrStatus = { status: "idle" | "reading" | "failed" | "offline" | "done"; progress: number };
type SavedAssignment = { people: string[]; units?: Record<string, number> };

function detectedChip(name: string, pct: number, amount = 0) {
  if (pct > 0) return `${name} ${pct}% terdeteksi`;
  if (amount > 0) return `${name} ${currency.format(amount)} terdeteksi`;
  return `${name} terdeteksi`;
}

export function PatunganApp() {
  const [state, setState] = useState(initialState);
  const [billId, setBillId] = useState<string | null>(null);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [step, setStep] = useState<StepIndex>(0);
  const [direction, setDirection] = useState(1);
  const [fontStatus, setFontStatus] = useState<"loading" | "ready" | "error">("loading");
  const [printOrigin, setPrintOrigin] = useState<{ top: number; left: number; width: number }>();
  const cta = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const bottomBar = useRef<HTMLDivElement>(null);
  const currentStep = useRef<StepIndex>(0);
  const navigated = useRef(false);
  const scrollPositions = useRef([0, 0, 0, 0, 0, 0, 0]);
  const [review, setReview] = useState(false);
  const restoreScroll = useRef(0);
  const [printing, setPrinting] = useState(false);
  const finishPrint = useRef<(() => void) | null>(null);
  const [personName, setPersonName] = useState("");
  const [printDuration, setPrintDuration] = useState(1.6);
  const [ready, setReady] = useState(false);
  const [shareError, setShareError] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [ocr, setOcr] = useState<OcrStatus>({ status: "idle", progress: 0 });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [even, setEven] = useState(false);
  const photoUrlRef = useRef("");
  const [viewer, setViewer] = useState(false);
  const viewerRef = useRef(false);
  const billIdRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  const billsRef = useRef<BillRecord[]>([]);
  billIdRef.current = billId;
  stateRef.current = state;
  billsRef.current = bills;
  const ocrProgress = useMotionValue(0);
  const workerRef = useRef<{ terminate: () => Promise<unknown> } | null>(null);
  const cancelled = useRef(false);
  const evenSnapshot = useRef<Map<string, SavedAssignment>>(new Map());
  const reduceMotion = useReducedMotion();
  const result = useMemo(() => calculateSplit(state), [state]);
  const shareHref = useMemo(() => {
    if (!ready) return "";
    const url = new URL(window.location.href);
    url.searchParams.set("s", encodeState(state));
    url.searchParams.set(stepParam, "6");
    if (billId) url.searchParams.set("bill", billId);
    url.searchParams.delete("start");
    return url.toString();
  }, [state, ready, billId]);

  const revokePhoto = useCallback(() => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = "";
    setPhotoUrl("");
  }, []);

  const writeBills = useCallback((next: BillRecord[], editing: { id: string; step: number; state: SplitState } | null) => {
    if (viewerRef.current) return;
    billsRef.current = next;
    setBills(next);
    try {
      window.localStorage.setItem(billsKey, JSON.stringify(next));
      window.localStorage.removeItem(legacyBillKey);
    } catch { /* The address bar still carries the open bill. */ }
    const url = new URL(window.location.href);
    if (editing) {
      url.searchParams.set("s", encodeState(editing.state));
      url.searchParams.set(stepParam, String(editing.step));
      url.searchParams.set("bill", editing.id);
    } else {
      url.searchParams.delete("s");
      url.searchParams.delete(stepParam);
      url.searchParams.delete("bill");
    }
    url.searchParams.delete("start");
    window.history.replaceState(null, "", url);
  }, []);

  const persistActive = useCallback((atStep: number, surface: "edit" | "home") => {
    if (viewerRef.current) return;
    const id = billIdRef.current;
    if (!id) return;
    const current = stateRef.current;
    const kept = billsRef.current.filter((bill) => bill.id !== id);
    if (!hasBillContent(current)) {
      writeBills(kept, null);
      return;
    }
    const readyDestinations = (current.destinations ?? []).map(commitDestination).filter((destination) => !destinationError(destination));
    if (readyDestinations.length) {
      try { window.localStorage.setItem(lastDestinationsKey, JSON.stringify(readyDestinations)); } catch { /* The bill itself still keeps the numbers. */ }
    }
    const record: BillRecord = { id, status: billStatus(current), step: atStep, flow: flowVersion, updatedAt: new Date().toISOString(), state: current };
    writeBills(upsertBill(billsRef.current, record), surface === "edit" ? { id, step: atStep, state: current } : null);
  }, [writeBills]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get("s");
    let stored: BillRecord[] = [];
    let legacy: SplitState | null = null;
    try {
      legacy = decodeState(window.localStorage.getItem(legacyBillKey));
      stored = loadBills(window.localStorage.getItem(billsKey), legacy);
    } catch { /* Storage can be blocked. */ }
    const fromUrl = decodeState(encoded);
    if (encoded && fromUrl) {
      viewerRef.current = true;
      setViewer(true);
      setBills(stored);
      setBillId(null);
      setState(fromUrl);
      setPrintDuration(0.45);
      currentStep.current = 6;
      setStep(6);
      setPrinting(true);
    } else if (params.get("start") === "scan") {
      const id = createId("bill");
      setBills(stored);
      setBillId(id);
      setState(initialState);
      currentStep.current = 1;
      setStep(1);
    } else {
      setBills(stored);
      setState(initialState);
      setBillId(null);
      currentStep.current = 0;
      setStep(0);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || viewer || !billId || step === 0) return;
    const handle = window.setTimeout(() => persistActive(step, "edit"), 300);
    return () => window.clearTimeout(handle);
  }, [state, step, ready, billId, viewer, persistActive]);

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
  const ctaLabel = invalidReason || (step === 6 ? "Bagikan struk" : step === 5 || step === 4 ? "Cetak struk" : step === 1 ? "Lanjut ke teman" : "Lanjut");

  function goTo(next: StepIndex) {
    if (next < 0 || next > 6 || next === currentStep.current) return;
    if (currentStep.current === 1 && next !== 1) revokePhoto();
    setReview(false);
    if (next === 0) persistActive(currentStep.current, "home");
    scrollPositions.current[currentStep.current] = window.scrollY;
    restoreScroll.current = next > currentStep.current ? 0 : scrollPositions.current[next];
    setDirection(next > currentStep.current ? 1 : -1);
    currentStep.current = next;
    navigated.current = true;
    setStep(next);
    if (next === 0) {
      setBillId(null);
      setState(initialState);
    }
    setShareError("");
  }

  function armPrint() {
    const edge = cta.current?.getBoundingClientRect();
    setPrintOrigin(edge ? { top: edge.top, left: edge.left, width: edge.width } : undefined);
    setPrintDuration(state.printedAt ? 0.45 : 1.6);
    setPrinting(true);
  }

  function skipTransfer() {
    setReview(false);
    armPrint();
    setState((current) => {
      const destinations = (current.destinations ?? []).map(commitDestination).filter((destination) => !destinationError(destination));
      return { ...current, destinations: destinations.length ? destinations : undefined, printedAt: new Date().toISOString(), receiptId: current.receiptId || createId("struk").toUpperCase() };
    });
    if (currentStep.current === 5) goTo(6);
  }

  function nextStep() {
    if (invalidReason) { setReview(true); return; }
    setReview(false);
    if (step === 6) {
      if (printing) finishPrint.current?.();
      else void copyLink();
      return;
    }
    const destination = nextDestination(step);
    if (destination === 6) {
      armPrint();
      setState((current) => ({
        ...current,
        ...(step === 5 && current.destinations ? { destinations: current.destinations.map(commitDestination) } : {}),
        printedAt: new Date().toISOString(),
        receiptId: current.receiptId || createId("struk").toUpperCase(),
      }));
    }
    goTo(destination);
  }

  function discardBill() {
    const id = billIdRef.current;
    if (id) writeBills(billsRef.current.filter((bill) => bill.id !== id), null);
    cancelScan();
    revokePhoto();
    evenSnapshot.current = new Map();
    flushSync(() => {
      setResetOpen(false);
      setBillId(null);
      setState(initialState);
      setPersonName("");
      setEven(false);
      setReview(false);
      setWarnings([]);
      setShareError("");
      setPrinting(false);
      setPhotoOpen(false);
    });
    if (currentStep.current !== 0) goTo(0);
  }

  function askReset() {
    if (viewerRef.current) return;
    if (!hasBillContent(stateRef.current)) {
      discardBill();
      return;
    }
    setResetOpen(true);
  }

  function leaveShare(event: { preventDefault: () => void }) {
    event.preventDefault();
    viewerRef.current = false;
    setViewer(false);
    window.history.pushState(null, "", "/");
    if (currentStep.current !== 0) goTo(0);
  }

  function addPerson() {
    const name = personName.trim();
    if (!name) return;
    const person = { id: createId(name), name };
    setState((current) => ({ ...current, people: [...current.people, person], payerId: current.payerId || person.id }));
    setPersonName("");
    document.getElementById("teman-label")?.focus();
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
        items: current.items.map((item) => releasePerson(item, id)),
      };
    });
    buzz();
    toast(`${removed.name} dihapus`, { duration: 4000, action: { label: "Urungkan", onClick: () => setState((current) => restorePerson(current, previous, removed)) } });
  }

  const setItems = useCallback((items: BillItem[]) => {
    setState((current) => ({ ...current, items }));
  }, []);

  function removeRow(id: string, reason: "swipe" | "blur") {
    const removed = state.items.find((item) => item.id === id);
    if (!removed) return;
    const empty = !removed.label.trim() && !removed.amount;
    const snapshot = state.items;
    setItems(withoutRow(state.items, id));
    if (empty && reason === "blur") return;
    buzz();
    toast("Item dihapus", { duration: 4000, action: { label: "Urungkan", onClick: () => setItems(snapshot) } });
  }

  function beginBill(next: StepIndex) {
    const id = createId("bill");
    flushSync(() => {
      setBillId(id);
      setState(initialState);
      setPrintDuration(1.6);
      setPrinting(false);
      setOcr({ status: "idle", progress: 0 });
      setReview(false);
    });
    if (currentStep.current !== next) goTo(next);
  }

  function openBill(record: BillRecord) {
    const destination = (record.step >= 1 && record.step <= 6 ? record.step : 1) as StepIndex;
    flushSync(() => {
      setBillId(record.id);
      setState(record.state);
      setPrintDuration(record.state.printedAt ? 0.45 : 1.6);
      setPrinting(destination === 6);
    });
    goTo(destination);
  }

  function startManual() {
    if (currentStep.current === 0) beginBill(1);
    else cancelScan();
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (currentStep.current === 0) beginBill(1);
    revokePhoto();
    const url = URL.createObjectURL(file);
    photoUrlRef.current = url;
    setPhotoUrl(url);
    setWarnings([]);
    cancelled.current = false;
    ocrProgress.set(0);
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
        onProgress: (progress) => { if (!cancelled.current) ocrProgress.set(progress); },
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
    setWarnings(parsed.warnings);
    setState((current) => ({
      ...current,
      merchant: parsed.merchant ?? current.merchant,
      date: parsed.date ?? current.date,
      eventName: parsed.merchant ?? current.eventName,
      discount: parsed.discount ?? 0,
      taxPct: parsed.tax?.pct ?? 0,
      servicePct: parsed.service?.pct ?? 0,
      taxAmount: parsed.tax?.amount ?? 0,
      serviceAmount: parsed.service?.amount ?? 0,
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
      evenSnapshot.current = new Map(state.items.map((item) => [item.id, { people: [...item.people], units: item.units ? { ...item.units } : undefined }]));
      setState((current) => assignEveryone(current));
    } else {
      setState((current) => ({
        ...current,
        items: current.items.map((item) => {
          const saved = evenSnapshot.current.get(item.id);
          if (!saved) return item;
          return saved.units ? { ...item, people: saved.people, units: saved.units } : { ...item, people: saved.people, units: undefined };
        }),
      }));
    }
    setEven(on);
  }

  const toggleItemPerson = useCallback((itemId: string, personId: string) => {
    setState((current) => ({
      ...current,
      items: current.items.map((item) => item.id === itemId ? togglePerson(item, personId) : item),
    }));
  }, []);

  const setItemUnits = useCallback((itemId: string, personId: string, count: number) => {
    setState((current) => ({
      ...current,
      items: current.items.map((item) => item.id === itemId ? setPersonUnits(item, personId, count) : item),
    }));
  }, []);

  const assignItem = useCallback((itemId: string) => {
    setState((current) => ({
      ...current,
      items: current.items.map((item) => item.id === itemId ? assignItemEveryone(item, current.people.map((person) => person.id)) : item),
    }));
  }, []);

  async function copyLink() {
    setShareError("");
    if (navigator.share) {
      try { await navigator.share({ title: "Patungan", text: "Struk patungan", url: shareHref }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(shareHref);
      toast("Link disalin", { duration: 2500 });
    } catch {
      setShareError("Link belum dibagikan. Salin alamat halaman dari browser.");
    }
  }

  if (!ready) return <main className="safe-page mx-auto max-w-[440px]" aria-busy="true"><p role="status" className="text-[13px] text-muted-foreground">Menyiapkan Patungan…</p></main>;

  return (
    <LayoutGroup id="patungan-flow">
      <Toaster position="top-center" />
      <main className={`safe-page mx-auto flex min-h-dvh w-full max-w-[440px] flex-col ${step === 0 || viewer ? "pb-8" : "patungan-shell"}`}>
        <header ref={header} className="app-header sticky top-0 z-[var(--z-header)] -mx-4 px-4 pb-3 pt-[env(safe-area-inset-top,0px)]">
          {viewer ? <a href="/" onClick={leaveShare} className="inline-flex min-h-11 items-center text-[15px] text-muted-foreground underline underline-offset-4">Bikin tagihan sendiri</a> : <div className="grid grid-cols-[44px_1fr_44px] items-center">
            <Button variant="ghost" size="icon" type="button" onClick={() => goTo(previousStep(step))} disabled={step === 0} aria-label="Kembali">
              <ChevronLeft className="size-6" aria-hidden="true" />
            </Button>
            <div className="flex justify-center gap-2" role="img" aria-label={step === 0 ? "Belum mulai" : `Langkah ${step} dari 6`}>
              {[1, 2, 3, 4, 5, 6].map((index) => {
                const filled = index <= step;
                return <span key={index} className={`rounded-full ${index === step ? "size-2" : "size-1.5"} ${filled ? "bg-primary" : "bg-border"}`} />;
              })}
            </div>
            {step === 0 ? <span className="block size-11" aria-hidden="true" /> : <Button variant="ghost" size="icon" type="button" onClick={askReset} aria-label="Mulai ulang" className="active:bg-foreground/[0.06]"><RotateCcw className="size-6" aria-hidden="true" /></Button>}
          </div>}
        </header>

        <div className="relative flex-1 overflow-x-clip">
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <StepBody scrollTop={restoreScroll.current} key={step} step={step} direction={direction} reduced={Boolean(reduceMotion)}>
              {step === 0 ? <StartStep ongoing={ongoingBill(bills)} recent={recentBills(bills)} onPhoto={(file) => void onPhoto(file)} onManual={startManual} onOpen={openBill} /> : null}
              {step === 1 ? <ItemsStep state={state} setState={setState} ocr={ocr} progress={ocrProgress} warnings={warnings} photoUrl={photoUrl} onPhoto={(file) => void onPhoto(file)} onCancel={cancelScan} onManual={startManual} onOpenPhoto={() => setPhotoOpen(true)} setItems={setItems} onRemove={removeRow} /> : null}
              {step === 2 ? <PeopleStep state={state} personName={personName} setPersonName={setPersonName} addPerson={addPerson} removePerson={removePerson} setPayer={(payerId) => { buzz(); setState((current) => ({ ...current, payerId })); }} reduced={Boolean(reduceMotion)} /> : null}
              {step === 3 ? <AssignStep state={state} even={even} onEven={toggleEven} onToggle={toggleItemPerson} onUnits={setItemUnits} onAll={assignItem} reduced={Boolean(reduceMotion)} /> : null}
              {step === 4 ? <FeesStep state={state} setState={setState} /> : null}
              {step === 5 ? <TransferStep state={state} review={review} onPatch={(patch) => setState((current) => ({ ...current, ...patch }))} onSkip={skipTransfer} /> : null}
              {step === 6 ? <ReceiptStep state={state} result={result} href={shareHref} duration={printDuration} origin={printOrigin} fontStatus={fontStatus} onRetryFont={loadReceiptFont} onPrintingChange={setPrinting} finishRef={finishPrint} goTo={goTo} editable={!viewer} /> : null}
            </StepBody>
          </AnimatePresence>
        </div>

        {step > 0 && !viewer ? <div ref={bottomBar} data-parked={photoOpen} data-hold={step === 6 && printing} inert={photoOpen || (step === 6 && printing)} className="app-bottom-bar safe-bottom-bar fixed z-[var(--z-cta)] mx-auto w-full max-w-[408px] bg-background">
          {shareError ? <p role="alert" className="mb-2 rounded-xl bg-white p-3 text-[13px] text-destructive">{shareError}</p> : null}
          {step === 1 ? <ItemTotals state={state} onPatch={(patch) => setState((current) => ({ ...current, ...patch }))} /> : null}
          {step === 3 || step === 4 ? <p className="flex items-center justify-center gap-2 py-1.5 text-[13px] tabular-nums">Total <span className="text-[17px]">{currency.format(result.roundedTotal)}</span> · {state.people.length} orang</p> : null}
          <Button size="lg" ref={cta} type="button" onClick={nextStep} disabled={Boolean(invalidReason)} aria-label={ctaLabel} className="relative h-11 w-full rounded-2xl px-5 text-[17px] font-semibold">
            <AnimatePresence mode="popLayout" initial={false}><FadingLabel key={ctaLabel} text={ctaLabel} /></AnimatePresence>
          </Button>
        </div> : null}
      </main>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mulai dari awal?</AlertDialogTitle>
            <AlertDialogDescription>Tagihan ini bakal dihapus.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel asChild><Button variant="outline" className="min-h-11 flex-1">Batal</Button></AlertDialogCancel>
            <AlertDialogAction asChild><Button variant="destructive" className="min-h-11 flex-1" onClick={discardBill}>Mulai ulang</Button></AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
    visible: { opacity: 1, transform: reduced ? "none" : "translateX(0px)", transition: { duration: reduced ? 0.15 : 0.3, ease: [0.32, 0.72, 0, 1] } },
    exit: (dir: number) => ({ opacity: 0, transform: reduced ? "none" : `translateX(${-24 * dir}px)`, transition: { duration: reduced ? 0.12 : 0.22, ease: [0.32, 0.72, 0, 1] } }),
  };
  return <motion.section ref={(node) => { element.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; }} className="flow-body relative min-h-[calc(100dvh-var(--header-height,80px)-var(--cta-height,110px)-48px)] py-5" data-step={step} data-direction={direction} inert={!present} aria-hidden={!present} custom={direction} variants={variants} initial="enter" animate="visible" exit="exit">{children}</motion.section>;
}

function placeName(bill: BillRecord) {
  return bill.state.merchant?.trim() || bill.state.eventName?.trim() || "Tanpa nama";
}

function StartStep({ ongoing, recent, onPhoto, onManual, onOpen }: {
  ongoing: BillRecord | null; recent: BillRecord[]; onPhoto: (file: File | undefined) => void; onManual: () => void; onOpen: (bill: BillRecord) => void;
}) {
  return <div className="space-y-4 pt-4">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Patungan</h1>
    {ongoing ? <button type="button" onClick={() => onOpen(ongoing)} className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.99]">
      <span className="block text-[13px] text-muted-foreground">Tagihan berlangsung</span>
      <span className="mt-1 block text-[17px]">{placeName(ongoing)}</span>
      <span className="mt-1 block text-[13px] tabular-nums text-muted-foreground">{currency.format(calculateSplit(ongoing.state).roundedTotal)} · {stepLabel[ongoing.step] || "Menu"}</span>
    </button> : null}
    <Button size="lg" className="h-14 w-full text-[17px]" asChild>
      <label onPointerEnter={() => prefetchReader()} onTouchStart={() => prefetchReader()}>
        Upload struk
        <input className="sr-only" type="file" accept="image/*" onChange={(event) => { onPhoto(event.target.files?.[0]); event.target.value = ""; }} />
      </label>
    </Button>
    <Button type="button" variant="ghost" className="h-11 w-full" onClick={onManual}>Isi manual</Button>
    {recent.length ? <div className="space-y-1 border-t border-[rgba(0,0,0,.08)] pt-4">
      <p className="text-[13px] text-muted-foreground">Terbaru</p>
      <ul>
        {recent.map((bill) => <li key={bill.id}>
          <button type="button" onClick={() => onOpen(bill)} className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left">
            <span className="min-w-0 truncate text-[15px]">{placeName(bill)}</span>
            <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{currency.format(calculateSplit(bill.state).roundedTotal)} · {bill.status === "complete" ? "Selesai" : (stepLabel[bill.step] || "Menu")}</span>
          </button>
        </li>)}
      </ul>
    </div> : null}
    <p className="text-[13px] text-muted-foreground">Foto diproses di HP kamu, tidak diunggah.</p>
  </div>;
}

function ItemsStep({ state, setState, ocr, progress, warnings, photoUrl, onPhoto, onCancel, onManual, onOpenPhoto, setItems, onRemove }: {
  state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>>; ocr: OcrStatus; progress: MotionValue<number>; warnings: string[]; photoUrl: string;
  onPhoto: (file: File | undefined) => void; onCancel: () => void; onManual: () => void; onOpenPhoto: () => void; setItems: (items: BillItem[]) => void; onRemove: (id: string, reason: "swipe" | "blur") => void;
}) {
  const retry = useRef<HTMLInputElement>(null);
  return <div className="space-y-4">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Menu</h1>
    <div className="grid gap-3">
      <div><Label htmlFor="merchant">Tempat</Label><Input id="merchant" name="tempat" autoComplete="off" autoCorrect="off" spellCheck={false} value={state.merchant || ""} onChange={(event) => setState((current) => ({ ...current, merchant: event.target.value, eventName: event.target.value }))} placeholder="Nama tempat" className="mt-1" /></div>
      <div><Label htmlFor="bill-date">Tanggal</Label><Input id="bill-date" name="tanggal-bon" autoComplete="off" value={state.date || ""} onChange={(event) => setState((current) => ({ ...current, date: event.target.value }))} placeholder="10/01/2020" className="mt-1" /></div>
    </div>
    {photoUrl ? <button type="button" onClick={onOpenPhoto} className="block"><img src={photoUrl} alt="Foto bon" className="h-16 w-16 rounded-lg object-cover" /></button> : null}
    {ocr.status === "reading" ? <div className="space-y-3">
      <OcrMeter progress={progress} />
      <div className="flex gap-2"><Button type="button" variant="outline" onClick={onCancel}>Batal</Button><Button type="button" variant="ghost" onClick={onManual}>Isi manual</Button></div>
      <Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" />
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
    {(state.taxDetected || state.serviceDetected) ? <div className="flex gap-2">{state.taxDetected ? <Badge>{detectedChip("Pajak", state.taxPct, state.taxAmount ?? 0)}</Badge> : null}{state.serviceDetected ? <Badge variant="secondary">{detectedChip("Service", state.servicePct, state.serviceAmount ?? 0)}</Badge> : null}</div> : null}
    {ocr.status === "reading" ? null : <>
      <ItemEditor items={state.items} onChange={setItems} onRemove={onRemove} />
    </>}
  </div>;
}

function PeopleStep({ state, personName, setPersonName, addPerson, removePerson, setPayer, reduced }: {
  state: SplitState; personName: string; setPersonName: (value: string) => void; addPerson: () => void; removePerson: (id: string) => void; setPayer: (id: string) => void; reduced: boolean;
}) {
  const ease = [0.23, 1, 0.32, 1] as const;
  const colors = identityMap(state.people);
  return <div className="space-y-5">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Teman</h1>
    <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); addPerson(); }}>
      <div className="min-w-0 flex-1"><Label htmlFor="teman-label">Nama teman</Label><Input id="teman-label" name="teman-label" value={personName} onChange={(event) => setPersonName(event.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" className="mt-1" /></div>
      <Button type="submit" aria-label="Tambah teman"><Plus aria-hidden="true" /></Button>
    </form>
    <ul className="divide-y divide-border">
      <AnimatePresence initial={false}>
        {state.people.map((person) => {
          const payer = state.payerId === person.id;
          return <motion.li key={person.id} className="overflow-hidden" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }} animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12, ease } }} transition={{ duration: 0.15, ease }}>
            <div className="flex items-center gap-3 py-2">
              <PersonFace name={person.name} color={colors.get(person.id)} className="size-12" />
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

const popEase = [0.23, 1, 0.32, 1] as const;

function AssignStep({ state, even, onEven, onToggle, onUnits, onAll, reduced }: {
  state: SplitState; even: boolean; onEven: (on: boolean) => void; reduced: boolean;
  onToggle: (itemId: string, personId: string) => void; onUnits: (itemId: string, personId: string, count: number) => void; onAll: (itemId: string) => void;
}) {
  const [activeId, setActiveId] = useState(state.people[0]?.id ?? "");
  useEffect(() => {
    if (!state.people.some((person) => person.id === activeId)) setActiveId(state.people[0]?.id ?? "");
  }, [state.people, activeId]);
  const active = state.people.find((person) => person.id === activeId) ?? state.people[0];
  const colors = useMemo(() => identityMap(state.people), [state.people]);
  const subtotals = useMemo(() => new Map(state.people.map((person) => [person.id, personSubtotal(state, person.id)])), [state]);
  const rows = useMemo(() => state.items.filter((item) => item.amount > 0 || item.label), [state.items]);
  return <div className="space-y-4">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Siapa makan apa</h1>
    <div className="sticky top-[var(--header-height,80px)] z-[6] -mx-1 bg-background px-1 pb-3 pt-1">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1">
          {state.people.map((person) => {
            const selected = person.id === active?.id;
            const subtotal = subtotals.get(person.id) ?? 0;
            const color = colors.get(person.id);
            return <button key={person.id} type="button" aria-pressed={selected} aria-label={`${person.name}, ${currency.format(subtotal)}`} data-person={person.id} onClick={() => setActiveId(person.id)} className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-1 text-center active:bg-foreground/[0.06] ${selected ? "bg-foreground/[0.04]" : "bg-transparent"}`}>
              <span className="rounded-full" style={selected && color ? { boxShadow: `0 0 0 2px ${color.ink}` } : undefined}>
                <PersonFace name={person.name} color={color} className="size-12" />
              </span>
              <span className="max-w-32 truncate text-[13px] leading-4">
                <span className={selected ? "font-semibold" : "font-normal"}>{person.name}</span>
                <span className="font-normal text-muted-foreground"> · {currency.format(subtotal)}</span>
              </span>
            </button>;
          })}
        </div>
        <Toggle pressed={even} onPressedChange={onEven} aria-label="Bagi Rata" className="shrink-0"><Percent aria-hidden="true" /> Bagi Rata</Toggle>
      </div>
      {even ? <p className="mt-2 text-[13px] text-muted-foreground">Matikan Bagi Rata untuk atur per item</p> : null}
    </div>
    {rows.map((item) => <AssignRow key={item.id} item={item} people={state.people} colors={colors} active={active} even={even} reduced={reduced} onToggle={onToggle} onUnits={onUnits} onAll={onAll} />)}
  </div>;
}

const AssignRow = memo(function AssignRow({ item, people, colors, active, even, reduced, onToggle, onUnits, onAll }: {
  item: BillItem; people: Person[]; colors: Map<string, Identity>; active?: Person; even: boolean; reduced: boolean;
  onToggle: (itemId: string, personId: string) => void; onUnits: (itemId: string, personId: string, count: number) => void; onAll: (itemId: string) => void;
}) {
  const qty = item.quantity ?? 1;
  const holderIds = itemHolders(item);
  const holders = people.filter((person) => holderIds.includes(person.id));
  const count = active ? personUnits(item, active.id) : 0;
  const assigned = holderIds.reduce((sum, id) => sum + personUnits(item, id), 0);
  const on = count > 0;
  const color = active ? colors.get(active.id) : undefined;
  return <div className={`relative border-b border-foreground/10 ${on ? "bg-foreground/[0.04]" : ""}`}>
    {on && color ? <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full" style={{ background: color.ink }} /> : null}
    <div className="flex items-start gap-1 py-2 pr-1 pl-3">
      <button type="button" aria-pressed={on} disabled={even || !active} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 text-left active:bg-foreground/[0.06] disabled:opacity-60" onClick={() => { if (active) onToggle(item.id, active.id); }}>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px]">{item.label || "Item"}</span>
          <span className="block text-[13px] tabular-nums text-muted-foreground">{currency.format(item.amount)} × {qty} = {currency.format(item.amount * qty)}</span>
          <span className="mt-1 flex min-h-5 items-center">{even ? <span className="text-[13px] text-muted-foreground">Semua</span> : <AvatarStack people={holders} colors={colors} reduced={reduced} />}</span>
        </span>
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${on ? "text-white" : "border border-foreground/25"}`} style={on && color ? { background: color.ink } : undefined}>
          {on ? <motion.span initial={reduced ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: reduced ? 0 : 0.15, ease: popEase }}><Check className="size-3.5" /></motion.span> : null}
        </span>
      </button>
      <button type="button" className="inline-flex h-11 shrink-0 items-center px-1 active:bg-foreground/[0.06] disabled:opacity-40" disabled={even || people.length < 2} onClick={() => onAll(item.id)}>
        <span className="inline-flex h-8 items-center rounded-full border border-foreground/15 px-3 text-[13px] font-normal text-foreground">Semua</span>
      </button>
    </div>
    {qty > 1 && active ? <div className="flex justify-end pr-1 pb-2 pl-3">
      <div className="inline-flex h-8 items-center rounded-full border border-foreground/15">
        <button type="button" className="grid h-8 w-11 place-items-center rounded-full text-foreground active:bg-foreground/[0.06] disabled:opacity-40" aria-label={`Kurangi ${item.label || "item"} untuk ${active.name}`} disabled={even || count <= 0} onClick={() => onUnits(item.id, active.id, count - 1)}><Minus className="size-4" aria-hidden="true" /></button>
        <span className="w-6 text-center text-[15px] tabular-nums">{count}</span>
        <button type="button" className="grid h-8 w-11 place-items-center rounded-full text-foreground active:bg-foreground/[0.06] disabled:opacity-40" aria-label={`Tambah ${item.label || "item"} untuk ${active.name}`} disabled={even || assigned >= qty} onClick={() => onUnits(item.id, active.id, count + 1)}><Plus className="size-4" aria-hidden="true" /></button>
      </div>
    </div> : null}
  </div>;
});

function AvatarStack({ people, colors, reduced }: { people: Person[]; colors: Map<string, Identity>; reduced: boolean }) {
  const shown = people.slice(0, 4);
  return <span className="flex items-center">
    <AnimatePresence initial={false}>
      {shown.map((person) => <motion.span key={person.id} className="inline-flex" layout={reduced ? false : "position"} initial={reduced ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.1 } }} transition={reduced ? { duration: 0 } : { duration: 0.15, ease: popEase, layout: { type: "spring", duration: 0.25, bounce: 0 } }}>
        <PersonFace name={person.name} color={colors.get(person.id)} className="size-5 text-[10px] ring-2 ring-background" />
      </motion.span>)}
    </AnimatePresence>
    {people.length > 4 ? <span className="ml-1 text-[13px] tabular-nums">+{people.length - 4}</span> : null}
  </span>;
}

function FeesStep({ state, setState }: { state: SplitState; setState: React.Dispatch<React.SetStateAction<SplitState>> }) {
  return <div className="space-y-5">
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Pajak & service</h1>
    <Card className="py-0 shadow-none"><CardContent className="space-y-4 p-4">
      <FeeRow label="Pajak / PB1" enabled={state.taxPct > 0 || Boolean(state.taxDetected) || (state.taxAmount ?? 0) > 0} detected={Boolean(state.taxDetected)} value={state.taxPct} amount={state.taxAmount ?? 0} included={Boolean(state.taxIncluded)} onEnabled={(enabled) => setState((current) => ({ ...current, taxPct: enabled ? current.taxPct || 10 : 0, taxAmount: enabled ? current.taxAmount : 0, taxDetected: enabled ? current.taxDetected : false }))} onValue={(taxPct) => setState((current) => ({ ...current, taxPct, taxAmount: 0 }))} onAmount={(taxAmount) => setState((current) => ({ ...current, taxAmount, taxPct: 0 }))} onIncluded={(taxIncluded) => setState((current) => ({ ...current, taxIncluded }))} />
      <FeeRow label="Service" enabled={state.servicePct > 0 || Boolean(state.serviceDetected) || (state.serviceAmount ?? 0) > 0} detected={Boolean(state.serviceDetected)} value={state.servicePct} amount={state.serviceAmount ?? 0} included={Boolean(state.serviceIncluded)} onEnabled={(enabled) => setState((current) => ({ ...current, servicePct: enabled ? current.servicePct || 5 : 0, serviceAmount: enabled ? current.serviceAmount : 0, serviceDetected: enabled ? current.serviceDetected : false }))} onValue={(servicePct) => setState((current) => ({ ...current, servicePct, serviceAmount: 0 }))} onAmount={(serviceAmount) => setState((current) => ({ ...current, serviceAmount, servicePct: 0 }))} onIncluded={(serviceIncluded) => setState((current) => ({ ...current, serviceIncluded }))} />
      <div><Label htmlFor="fee-discount">Diskon</Label><div className="mt-1"><PriceInput id="fee-discount" aria-label="Diskon" value={state.discount ?? 0} onChange={(discount) => setState((current) => ({ ...current, discount }))} /></div></div>
    </CardContent></Card>
  </div>;
}

function FeeRow({ label, enabled, detected, value, amount = 0, included, onEnabled, onValue, onAmount, onIncluded }: {
  label: string; enabled: boolean; detected: boolean; value: number; amount?: number; included: boolean; onEnabled: (enabled: boolean) => void; onValue: (value: number) => void; onAmount: (amount: number) => void; onIncluded: (included: boolean) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value ? String(value) : "");
  const chip = label.startsWith("Pajak") ? "Pajak" : label;
  const rupiah = amount > 0 && value === 0;
  useEffect(() => { if (document.activeElement !== input.current) setDraft(value ? String(value) : ""); }, [value, enabled]);
  return <div className="space-y-3">
    <div className="flex min-h-11 items-center gap-3">
      <Label htmlFor={`${id}-switch`} className="flex-1 text-[17px]">{label}</Label>
      {detected ? <Badge>{detectedChip(chip, value, amount)}</Badge> : null}
      <Switch id={`${id}-switch`} checked={enabled} onCheckedChange={onEnabled} />
    </div>
    {enabled ? <>
      {rupiah ? <div><Label htmlFor={`${id}-amount`}>{label}</Label><div className="mt-1"><PriceInput id={`${id}-amount`} aria-label={label} value={amount} onChange={onAmount} /></div></div> : <div className="flex items-center justify-between gap-3">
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
      </div>}
      <ToggleGroup type="single" value={included ? "included" : "added"} onValueChange={(next) => { if (next) onIncluded(next === "included"); }} aria-label={`Cara hitung ${label}`} className="w-full rounded-xl bg-muted p-1">
        <ToggleGroupItem value="added" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Tambah di atas</ToggleGroupItem>
        <ToggleGroupItem value="included" className="min-h-11 flex-1 text-[13px] data-[state=on]:bg-background">Sudah termasuk</ToggleGroupItem>
      </ToggleGroup>
    </> : null}
  </div>;
}

function PersonFace({ name, color, className = "" }: { name: string; color?: Identity; className?: string }) {
  return <Avatar className={className}><AvatarFallback className="text-[13px] font-semibold" style={{ background: color?.bg, color: color?.ink }}>{initials(name)}</AvatarFallback></Avatar>;
}
