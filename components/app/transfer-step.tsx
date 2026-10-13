"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createId, type SplitState } from "@/lib/split";
import { commitDestination, destinationError, destinationLabel, groupAccount, knownMethod, lastDestinationsKey, loadLastDestinations, payMethods, rekeningDigits, type Destination } from "@/lib/transfer";

export function TransferStep({ state, review, onPatch, onSkip }: {
  state: SplitState;
  review: boolean;
  onPatch: (patch: Partial<SplitState>) => void;
  onSkip: () => void;
}) {
  const [suggestion, setSuggestion] = useState<Destination[]>([]);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const destinations = state.destinations ?? [];

  useEffect(() => {
    try { setSuggestion(loadLastDestinations(window.localStorage.getItem(lastDestinationsKey))); } catch { /* Storage can be blocked. */ }
  }, []);

  function patchDestinations(next: Destination[]) {
    onPatch({ destinations: next });
  }

  function update(id: string, patch: Partial<Destination>) {
    patchDestinations(destinations.map((destination) => destination.id === id ? { ...destination, ...patch } : destination));
  }

  function addRekening() {
    const id = createId("rekening");
    flushSync(() => patchDestinations([...destinations, { id, method: "", account: "" }]));
    document.getElementById(`bank-${id}`)?.focus();
  }

  return <div className="space-y-5">
    <div>
      <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Transfer ke</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">Rekening atau e-wallet buat narik uang. Boleh dikosongin.</p>
    </div>
    {destinations.length === 0 && suggestion.length ? <button type="button" className="flex min-h-11 w-full items-center rounded-xl border border-border bg-card px-3 text-left text-[15px]" onClick={() => patchDestinations(suggestion.map((destination) => ({ ...commitDestination(destination), id: createId("rekening") })))}>
      <span className="min-w-0 flex-1 truncate">Pakai lagi · {destinationLabel(suggestion[0].method)} {groupAccount(suggestion[0])}</span>
    </button> : null}
    <ul className="space-y-4">
      {destinations.map((destination) => {
        const message = (review || touched.has(destination.id)) ? destinationError(destination) : "";
        const selected = knownMethod(destination.method);
        return <li key={destination.id} className="space-y-3 rounded-2xl border border-border p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor={`bank-${destination.id}`}>Bank atau e-wallet</Label>
              <Input id={`bank-${destination.id}`} name={`bank-${destination.id}`} value={destination.method} placeholder="BCA, GoPay, Jago…" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="next" data-1p-ignore="true" data-lpignore="true" onChange={(event) => update(destination.id, { method: event.target.value })} className="mt-1" />
            </div>
            <Button type="button" size="icon" variant="ghost" className="mt-6" aria-label={`Hapus ${destinationLabel(destination.method) || "rekening"}`} onClick={() => patchDestinations(destinations.filter((item) => item.id !== destination.id))}><Trash2 className="size-5" aria-hidden="true" /></Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {payMethods.filter((method) => method.id !== "other-bank").map((method) => <button key={method.id} type="button" aria-pressed={selected?.id === method.id} className="inline-flex h-11 items-center rounded-full border border-border px-3 text-[15px] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={() => update(destination.id, { method: method.name })}>{method.name}</button>)}
          </div>
          <div>
            <Label htmlFor={`nomor-${destination.id}`}>Nomor</Label>
            <Input id={`nomor-${destination.id}`} name={`nomor-${destination.id}`} inputMode="numeric" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" data-1p-ignore="true" data-lpignore="true" aria-invalid={message ? true : undefined} value={groupAccount(destination)} onBlur={() => setTouched((current) => new Set(current).add(destination.id))} onChange={(event) => update(destination.id, { account: rekeningDigits(event.target.value).slice(0, 20) })} className="mt-1" />
            {message ? <p role="alert" className="mt-1 flex items-center gap-1 text-[13px] text-destructive"><CircleAlert className="size-4 shrink-0" aria-hidden="true" />{message}</p> : null}
          </div>
          <div>
            <Label htmlFor={`atas-${destination.id}`}>Atas nama</Label>
            <Input id={`atas-${destination.id}`} name={`atas-nama-${destination.id}`} value={destination.holder || ""} placeholder="Opsional" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" data-1p-ignore="true" data-lpignore="true" onChange={(event) => update(destination.id, { holder: event.target.value })} className="mt-1" />
          </div>
        </li>;
      })}
    </ul>
    <Button type="button" variant="outline" className="h-11 w-full" onClick={addRekening}>+ Tambah rekening</Button>
    <Button type="button" variant="ghost" className="h-11 w-full" onClick={onSkip}>Lewati</Button>
  </div>;
}
