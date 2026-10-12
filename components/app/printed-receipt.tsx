"use client";

import { ChevronDown } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { motion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RollingNumber } from "@/components/craft/rolling-number";
import { currency, type PersonShare, type SplitResult, type SplitState } from "@/lib/split";

type ReceiptContextValue = {
  state: SplitState;
  result: SplitResult;
  href: string;
  expanded: Set<string>;
  onOpenChange: (id: string, open: boolean) => void;
  toggleAll: () => void;
  allOpen: boolean;
};
const ReceiptContext = createContext<ReceiptContextValue | null>(null);

function useReceipt() {
  const context = useContext(ReceiptContext);
  if (!context) throw new Error("Receipt parts require a PrintedReceipt provider.");
  return context;
}

export function PrintedReceipt({ state, result, href }: { state: SplitState; result: SplitResult; href: string }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const root = useRef<HTMLDivElement>(null);
  const printing = useRef(false);
  const allOpen = result.shares.length > 0 && result.shares.every((share) => expanded.has(share.id));

  useEffect(() => {
    let previous: HTMLDetailsElement[] = [];
    function beforePrint() {
      const details = [...(root.current?.querySelectorAll("details") ?? [])];
      previous = details.filter((element) => element.open);
      printing.current = true;
      details.forEach((element) => { element.open = true; });
    }
    function afterPrint() {
      root.current?.querySelectorAll("details").forEach((element) => { element.open = previous.includes(element); });
      printing.current = false;
    }
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => { window.removeEventListener("beforeprint", beforePrint); window.removeEventListener("afterprint", afterPrint); };
  }, []);

  function onOpenChange(id: string, open: boolean) {
    if (printing.current) return;
    setExpanded((current) => {
      if (current.has(id) === open) return current;
      const next = new Set(current);
      if (open) next.add(id); else next.delete(id);
      return next;
    });
  }

  return (
    <ReceiptContext.Provider value={{ state, result, href, expanded, onOpenChange, allOpen,
      toggleAll: () => setExpanded(allOpen ? new Set() : new Set(result.shares.map((share) => share.id))) }}>
      <div ref={root}>
        <ReceiptHeader />
        <ReceiptSummary />
        <ReceiptDetails />
        <ReceiptFooter />
      </div>
    </ReceiptContext.Provider>
  );
}

function ReceiptHeader() {
  const { state } = useReceipt();
  const date = state.printedAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.printedAt)) : "";
  return <header className="thermal-header">
    <h1 data-step-heading tabIndex={-1}>PATUNGAN</h1>
    {state.eventName ? <p>{state.eventName}</p> : null}
    <p>{date}</p>
    <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
  </header>;
}

function ReceiptSummary() {
  const { state, result } = useReceipt();
  const added = [state.taxPct > 0 && !state.taxIncluded ? `PB1 ${state.taxPct}%` : "",
    state.servicePct > 0 && !state.serviceIncluded ? `Service ${state.servicePct}%` : ""].filter(Boolean);
  const status = added.length ? `+ ${added.join(" · ")}` : state.taxPct > 0 && state.taxIncluded ? "Sudah termasuk pajak" : "Belum termasuk pajak";
  return <section className="thermal-group-summary" aria-label="Ringkasan patungan">
    {result.shares.map((share) => <ReceiptLine key={share.id} label={share.name}>
      <span className="thermal-person-amount">{currency.format(share.rounded)}</span>
    </ReceiptLine>)}
    <p className="thermal-note">{status}</p>
    <motion.div className="thermal-line thermal-grand-total" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] as const }}>
      <span>Grand total</span><i aria-hidden="true" /><RollingNumber value={result.roundedTotal} className="thermal-amount" />
    </motion.div>
  </section>;
}

function ReceiptDetails() {
  const { result, allOpen, toggleAll } = useReceipt();
  return <section className="thermal-details" aria-label="Rincian per orang">
    {result.shares.length ? <button type="button" className="thermal-details-toggle" onClick={toggleAll} aria-expanded={allOpen}>
      {allOpen ? "Tutup rincian" : "Lihat rincian"}
    </button> : null}
    {result.shares.map((share) => <ReceiptPersonDetail key={share.id} share={share} />)}
  </section>;
}

function ReceiptPersonDetail({ share }: { share: PersonShare }) {
  const { state, expanded, onOpenChange } = useReceipt();
  return <details className="thermal-person" open={expanded.has(share.id)} onToggle={(event) => onOpenChange(share.id, event.currentTarget.open)}>
    <summary className="thermal-line">
      <ChevronDown className="detail-chevron size-4 shrink-0" aria-hidden="true" />
      <span className="thermal-person-name" title={share.name}>{share.name}</span><i aria-hidden="true" />
      <span className="thermal-person-amount">{currency.format(share.rounded)}</span>
    </summary>
    <div className="thermal-detail-content">
      <p className="thermal-full-name">{share.name}</p>
      <div className="thermal-column-labels"><span>Item</span><span>Qty</span><span>Jumlah</span></div>
      {share.lines.map((line) => <div key={line.id} className="thermal-item">
        <span title={line.label}>{line.divisor > 1 ? `1/${line.divisor} ` : ""}{line.label}</span>
        <span>{line.quantity}</span><span>{currency.format(line.amount)}</span>
      </div>)}
      <div className="thermal-breakdown">
        <ReceiptLine label="Subtotal"><span>{currency.format(share.subtotal)}</span></ReceiptLine>
        {state.servicePct > 0 ? <ReceiptLine label={`Service ${state.servicePct}%`}><span>{currency.format(share.service)}</span></ReceiptLine> : null}
        {state.taxPct > 0 ? <ReceiptLine label={`PB1 ${state.taxPct}%`}><span>{currency.format(share.tax)}</span></ReceiptLine> : null}
      </div>
    </div>
  </details>;
}

function ReceiptFooter() {
  const { state, result, href } = useReceipt();
  return <footer className="thermal-footer">
    {result.payer ? <ReceiptLine label="Dibayar oleh"><span className="thermal-payer" title={result.payer.name}>{result.payer.name}</span></ReceiptLine> : null}
    {href ? <>
      {href.length <= 2900 ? <QRCodeSVG value={href} level="L" size={220} marginSize={4} title="Pindai untuk membuka struk Patungan" className="thermal-qr" /> : <p className="thermal-note">Struk panjang. Gunakan Bagikan struk untuk mengirim link.</p>}
      <a className="thermal-digital-link" href={href}>Buka struk digital</a>
    </> : null}
    <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
    <p className="thermal-receipt-id">#{state.receiptId}</p>
    <p className="thermal-thanks">Terima kasih<br />Sampai makan berikutnya.</p>
  </footer>;
}

function ReceiptLine({ label, children }: { label: string; children: ReactNode }) {
  return <div className="thermal-line"><span title={label}>{label}</span><i aria-hidden="true" />{children}</div>;
}
