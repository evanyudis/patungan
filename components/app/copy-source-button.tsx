"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopySourceButton({ source }: { source: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(source);
    if ("vibrate" in navigator) navigator.vibrate?.(12);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--ink)] px-4 text-sm font-medium text-[var(--paper)] shadow-[var(--surface-shadow)] active:scale-[0.96] motion-safe:transition-[transform,background-color] motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
    >
      {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      {copied ? "Tersalin" : "Copy code"}
    </button>
  );
}
