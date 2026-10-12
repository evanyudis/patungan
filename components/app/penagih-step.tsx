"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { createId, type SplitState } from "@/lib/split";
import { destinationError, groupAccount, isWallet, lastDestinationsKey, loadLastDestinations, normalizePhone, payMethod, payMethods, rekeningDigits, type Destination, type PayMethod } from "@/lib/transfer";

export function PenagihStep({ state, review, onPatch, onSkip }: {
  state: SplitState;
  review: boolean;
  onPatch: (patch: Partial<SplitState>) => void;
  onSkip: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Destination[]>([]);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const pendingFocus = useRef<string | null>(null);
  const destinations = state.destinations ?? [];

  useEffect(() => {
    try { setSuggestion(loadLastDestinations(window.localStorage.getItem(lastDestinationsKey))); } catch { /* Storage can be blocked. */ }
  }, []);

  function patchDestinations(next: Destination[]) {
    onPatch({ destinations: next });
  }

  function choose(method: PayMethod) {
    const id = editing ?? createId("tujuan");
    const current = destinations.find((destination) => destination.id === id);
    const next = current
      ? destinations.map((destination) => destination.id === id ? { ...destination, method, account: "", holder: undefined } : destination)
      : [...destinations, { id, method, account: "" }];
    pendingFocus.current = id;
    flushSync(() => patchDestinations(next));
    setEditing(null);
    setOpen(false);
  }

  function update(id: string, patch: Partial<Destination>) {
    patchDestinations(destinations.map((destination) => destination.id === id ? { ...destination, ...patch } : destination));
  }

  return <div className="space-y-5">
    <div>
      <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Penagih</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">Yang nagih uangnya, kalau bukan kamu. Boleh dikosongin.</p>
    </div>
    <div>
      <Label htmlFor="nama-penagih">Nama penagih</Label>
      <Input id="nama-penagih" name="nama-penagih" value={state.collectorName || ""} placeholder="Nama" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => onPatch({ collectorName: event.target.value })} className="mt-1" />
    </div>
    {destinations.length === 0 && suggestion.length ? <button type="button" className="flex min-h-11 w-full items-center rounded-xl border border-border bg-card px-3 text-left text-[15px]" onClick={() => patchDestinations(suggestion.map((destination) => ({ ...destination, id: createId("tujuan") })))}>
      <span className="min-w-0 flex-1 truncate">Pakai lagi · {payMethod(suggestion[0].method).name} {groupAccount(suggestion[0])}</span>
    </button> : null}
    <ul className="space-y-4">
      {destinations.map((destination) => {
        const method = payMethod(destination.method);
        const wallet = isWallet(destination.method);
        const message = (review || touched.has(destination.id)) ? destinationError(destination) : "";
        return <li key={destination.id} className="space-y-3 rounded-2xl border border-border p-3">
          <div className="flex items-center gap-2">
            <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => { setEditing(destination.id); setOpen(true); }}>
              <MethodMark method={method} />
              <span className="min-w-0 flex-1 truncate text-[17px]">{method.name}</span>
            </button>
            <Button type="button" size="icon" variant="ghost" aria-label={`Hapus ${method.name}`} onClick={() => patchDestinations(destinations.filter((item) => item.id !== destination.id))}><Trash2 className="size-5" aria-hidden="true" /></Button>
          </div>
          <div>
            <Label htmlFor={`tujuan-${destination.id}`}>{wallet ? "Nomor HP" : "Nomor rekening"}</Label>
            <Input id={`tujuan-${destination.id}`} name={wallet ? "tel" : `rekening-${destination.id}`} inputMode={wallet ? "tel" : "numeric"} autoComplete={wallet ? "tel" : "off"} autoCorrect="off" spellCheck={false} enterKeyHint="done" data-1p-ignore={wallet ? undefined : "true"} data-lpignore={wallet ? undefined : "true"} aria-invalid={message ? true : undefined} value={destination.account} onBlur={() => { setTouched((current) => new Set(current).add(destination.id)); if (wallet) update(destination.id, { account: normalizePhone(destination.account) }); }} onChange={(event) => update(destination.id, { account: wallet ? event.target.value : rekeningDigits(event.target.value).slice(0, 16) })} className="mt-1" />
            {message ? <p role="alert" className="mt-1 flex items-center gap-1 text-[13px] text-destructive"><CircleAlert className="size-4 shrink-0" aria-hidden="true" />{message}</p> : null}
          </div>
          {wallet ? null : <div>
            <Label htmlFor={`atas-${destination.id}`}>Atas nama</Label>
            <Input id={`atas-${destination.id}`} name={`atas-nama-${destination.id}`} value={destination.holder || ""} placeholder="Opsional" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" data-1p-ignore="true" data-lpignore="true" onChange={(event) => update(destination.id, { holder: event.target.value })} className="mt-1" />
          </div>}
        </li>;
      })}
    </ul>
    <Button type="button" variant="outline" className="h-11 w-full" onClick={() => { setEditing(null); setOpen(true); }}>+ Tambah tujuan</Button>
    <Button type="button" variant="ghost" className="h-11 w-full" onClick={onSkip}>Lewati</Button>
    <Sheet open={open} onOpenChange={(next) => { setOpen(next); if (!next) setEditing(null); }}>
      <SheetContent side="bottom" showCloseButton={false} className="rounded-t-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onCloseAutoFocus={(event) => {
        const id = pendingFocus.current;
        if (!id) return;
        event.preventDefault();
        pendingFocus.current = null;
        document.getElementById(`tujuan-${id}`)?.focus();
      }}>
        <SheetTitle className="px-1 pt-4 text-[17px]">Tujuan transfer</SheetTitle>
        <MethodList title="Bank" kind="bank" onChoose={choose} />
        <MethodList title="E-wallet" kind="wallet" onChoose={choose} />
      </SheetContent>
    </Sheet>
  </div>;
}

function MethodList({ title, kind, onChoose }: { title: string; kind: "bank" | "wallet"; onChoose: (method: PayMethod) => void }) {
  return <div className="mt-2">
    <p className="px-1 text-[13px] text-muted-foreground">{title}</p>
    <ul>
      {payMethods.filter((method) => method.kind === kind).map((method) => <li key={method.id}>
        <button type="button" className="flex h-11 w-full items-center gap-3 text-left" onClick={() => onChoose(method.id)}>
          <MethodMark method={method} />
          <span className="text-[17px]">{method.name}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}

function MethodMark({ method }: { method: ReturnType<typeof payMethod> }) {
  return <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full text-[11px] font-semibold" style={{ background: method.bg, color: method.ink }}>{method.mark}</span>;
}
