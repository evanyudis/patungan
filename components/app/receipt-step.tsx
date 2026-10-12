"use client";

import type { CSSProperties, RefObject } from "react";
import { ReceiptPrinter } from "@/components/craft/receipt-printer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { StepIndex } from "@/lib/flow";
import { calculateSplit, type SplitState } from "@/lib/split";
import { PrintedReceipt } from "./printed-receipt";

export function ReceiptStep({ state, result, href, duration, origin, fontStatus, onRetryFont, onPrintingChange, finishRef, goTo }: {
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
}) {
  return <div className="receipt-step space-y-3" style={fontStatus === "error" ? { "--font-receipt": '"Courier New"' } as CSSProperties : undefined}>
    <h1 className="text-[28px] font-semibold tracking-[-0.02em]" data-step-heading tabIndex={-1}>Struk</h1>
    {fontStatus === "error" ? <div role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground"><span>Font struk belum termuat</span><Button variant="link" type="button" onClick={onRetryFont}>Coba lagi</Button></div> : null}
    <Card className="border bg-background py-3 shadow-none"><CardContent className="px-2"><ReceiptPrinter layout="document" origin={origin} duration={duration} ready={fontStatus !== "loading"} onPrintingChange={onPrintingChange} finishRef={finishRef}><PrintedReceipt state={state} result={result} href={href} /></ReceiptPrinter></CardContent></Card>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="ghost" onClick={() => goTo(1)}>Ubah item</Button>
      <Button type="button" variant="ghost" onClick={() => goTo(2)}>Ubah teman</Button>
      <Button type="button" variant="ghost" onClick={() => goTo(4)}>Ubah biaya</Button>
    </div>
  </div>;
}
