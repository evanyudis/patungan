"use client";

import type { CSSProperties, RefObject } from "react";
import { ChevronRight, List, Percent, Users, Wallet } from "lucide-react";
import { ReceiptPrinter } from "@/components/craft/receipt-printer";
import { Button } from "@/components/ui/button";
import type { StepIndex } from "@/lib/flow";
import { calculateSplit, type SplitState } from "@/lib/split";
import { PrintedReceipt } from "./printed-receipt";

const edits = [
  { step: 1 as const, label: "Ubah item", icon: List },
  { step: 4 as const, label: "Ubah biaya", icon: Percent },
  { step: 2 as const, label: "Ubah teman", icon: Users },
  { step: 5 as const, label: "Ubah transfer", icon: Wallet },
];

export function ReceiptStep({ state, result, href, duration, origin, fontStatus, onRetryFont, onPrintingChange, finishRef, goTo, editable = true }: {
  state: SplitState;
  result: ReturnType<typeof calculateSplit>;
  href: string;
  duration: number;
  origin?: { top: number; left: number; width: number };
  fontStatus: "loading" | "ready" | "error";
  onRetryFont: () => void;
  onPrintingChange: (printing: boolean) => void;
  finishRef: RefObject<(() => void) | null>;
  goTo: (step: StepIndex) => void;
  editable?: boolean;
}) {
  return <div className="receipt-step space-y-3" style={fontStatus === "error" ? { "--font-receipt": '"Courier New"' } as CSSProperties : undefined}>
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Struk</h1>
    {fontStatus === "error" ? <div role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground"><span>Font struk belum termuat</span><Button variant="link" type="button" onClick={onRetryFont}>Coba lagi</Button></div> : null}
    <ReceiptPrinter layout="document" origin={origin} duration={duration} ready={fontStatus !== "loading"} onPrintingChange={onPrintingChange} finishRef={finishRef}><PrintedReceipt state={state} result={result} href={href} /></ReceiptPrinter>
    {editable ? <nav aria-label="Ubah tagihan" className="overflow-hidden rounded-2xl border border-foreground/10">
      {edits.map((edit, index) => {
        const Icon = edit.icon;
        return <button key={edit.label} type="button" onClick={() => goTo(edit.step)} className="relative flex h-11 w-full items-center gap-3 px-3 text-left text-[15px] font-normal text-foreground outline-none active:bg-foreground/[0.08] focus-visible:bg-foreground/[0.04]">
          {index > 0 ? <span aria-hidden="true" className="absolute top-0 right-3 left-11 border-t border-foreground/10" /> : null}
          <Icon className="size-5 shrink-0 text-foreground/70" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{edit.label}</span>
          <ChevronRight className="size-4 shrink-0 text-foreground/40" aria-hidden="true" />
        </button>;
      })}
    </nav> : null}
  </div>;
}
