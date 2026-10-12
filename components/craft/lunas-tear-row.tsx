"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { PaidButton } from "./paid-button";
import { RollingNumber } from "./rolling-number";
type PersonShare = { id: string; name: string; rounded: number; items?: string[] };
const currency = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

const demoShares: PersonShare[] = [
  { id: "dita", name: "Dita", rounded: 57500, items: ["Sate ayam", "Es teh"] },
  { id: "rio", name: "Rio", rounded: 70500, items: ["Nasi goreng", "Kopi"] },
  { id: "evan", name: "Evan", rounded: 42000, items: ["Mie ayam"] },
];

type LunasTearRowProps = {
  share: PersonShare;
  payerId?: string;
  paid: boolean;
  onPaidChange: (paid: boolean) => void;
  compact?: boolean;
  exitDown?: boolean;
};

function pulse(ms = 18) {
  if ("vibrate" in navigator) navigator.vibrate?.(ms);
}

export function LunasTearRow({ share, payerId, paid, onPaidChange, compact = false, exitDown = false }: LunasTearRowProps) {
  const reduceMotion = useReducedMotion();

  function setPaid(next: boolean) {
    onPaidChange(next);
    pulse(next ? 22 : 14);
  }

  return (
    <motion.div
      layout={reduceMotion ? false : "position"}
      layoutId={reduceMotion ? undefined : `lunas-row-${share.id}`}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: paid ? -10 : 12, rotate: paid ? -0.6 : 0 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: exitDown ? 34 : -18, rotate: exitDown ? 1.8 : -0.6 }}
      transition={reduceMotion ? { duration: 0, ease: "easeOut" } : { type: "spring", duration: 0.28, bounce: exitDown ? 0.18 : 0 }}
      style={{ borderTop: "1px dashed var(--line-strong)" }}
      className={`receipt-tear-row ${compact ? "bg-[var(--paper)] px-3 py-2" : "bg-[var(--fill)] p-3"} space-y-2 rounded-[14px]`}
    >
      <button type="button" onClick={() => setPaid(!paid)} aria-label={`${paid ? "Batalkan lunas" : "Tandai lunas"} untuk ${share.name}`} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block break-words text-[17px] font-semibold">{share.name}</span>
          {!compact ? <span className="block text-sm text-[var(--muted)]">{share.items?.join(" · ") || "Bagi rata"}</span> : null}
          {share.id === payerId ? <span className="block text-xs text-[var(--muted)]">Pembayar</span> : null}
        </span>
        {compact ? <RollingNumber value={share.rounded} className="shrink-0 justify-end text-base" /> : null}
      </button>
      {!compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RollingNumber value={share.rounded} className="justify-start text-lg" />
          <PaidButton paid={paid} onChange={setPaid} vibrate={false} />
        </div>
      ) : null}
    </motion.div>
  );
}

export function LunasTearRowDemo() {
  const [paid, setPaid] = useState<Record<string, boolean>>({ rio: true });
  const unpaid = demoShares.filter((share) => !paid[share.id]);
  const paidShares = demoShares.filter((share) => paid[share.id]);
  const reduceMotion = useReducedMotion();

  function setSharePaid(id: string, next: boolean) {
    setPaid((current) => ({ ...current, [id]: next }));
  }

  return (
    <div className="grid min-h-96 place-items-center rounded-[16px] bg-[var(--paper-raised)] p-3 shadow-[var(--surface-shadow)]">
      <div className="w-full max-w-sm">
        <div className="rounded-[16px] bg-[var(--paper)] p-5 shadow-[var(--surface-shadow)]">
          <p className="text-sm text-[var(--muted)]">Total patungan</p>
          <div className="font-numeric mt-2 text-3xl font-semibold">{currency.format(170000)}</div>
          <div className="receipt-row-stack mt-5 space-y-2">
            <AnimatePresence initial={false}>
              {unpaid.map((share) => (
                <LunasTearRow key={share.id} share={share} paid={false} onPaidChange={(next) => setSharePaid(share.id, next)} exitDown />
              ))}
            </AnimatePresence>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {paidShares.length ? (
            <motion.div
              layout={reduceMotion ? false : "position"}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduceMotion ? { duration: 0, ease: "easeOut" } : { type: "spring", duration: 0.26, bounce: 0 }}
              className="receipt-paid-stub mt-3 rounded-b-[16px] bg-[var(--paper-soft)] p-3 shadow-[var(--surface-shadow)]"
            >
              <p className="mb-2 px-1 text-xs font-semibold uppercase text-[var(--muted)]">Lunas</p>
              <div className="space-y-2">
                {paidShares.map((share) => (
                  <LunasTearRow key={share.id} share={share} paid onPaidChange={(next) => setSharePaid(share.id, next)} compact />
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
