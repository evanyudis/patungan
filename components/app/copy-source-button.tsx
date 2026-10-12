"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function CopySourceButton({ source }: { source: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      navigator.vibrate?.(12);
      setFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--foreground)] px-4 text-sm font-normal text-[var(--background)] motion-safe:transition-[transform,background-color] motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
    >
      {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      {failed ? "Coba salin lagi" : copied ? "Tersalin" : "Copy code"}
    </Button>
  );
}
