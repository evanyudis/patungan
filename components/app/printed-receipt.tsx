"use client";

import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { flushSync } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RollingNumber } from "@/components/craft/rolling-number";
import { identityMap } from "@/lib/avatar";
import { currency, type PersonShare, type SplitResult, type SplitState } from "@/lib/split";
import { destinationLabel, groupAccount, rekeningDigits, type Destination } from "@/lib/transfer";

type ReceiptContextValue = {
  state: SplitState;
  result: SplitResult;
  href: string;
  expanded: Set<string>;
  onOpenChange: (ids: string[]) => void;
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
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const printExpanded = useRef<Set<string>>(new Set());

  const allOpen = result.shares.length > 0 && result.shares.every((share) => expanded.has(share.id));

  useEffect(() => {
    function beforePrint() {
      printExpanded.current = expandedRef.current;
      flushSync(() => setExpanded(new Set(result.shares.map((share) => share.id))));
    }
    function afterPrint() { setExpanded(printExpanded.current); }
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => { window.removeEventListener("beforeprint", beforePrint); window.removeEventListener("afterprint", afterPrint); };
  }, [result.shares]);

  function onOpenChange(ids: string[]) { setExpanded(new Set(ids)); }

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
  const printed = state.printedAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.printedAt)) : "";
  const place = state.merchant || state.eventName;
  const when = state.date || printed;
  return <header className="thermal-header">
    <span className="thermal-mark" aria-hidden="true" />
    <h1 data-step-heading tabIndex={-1}>PATUNGAN</h1>
    {place ? <p className="thermal-place">{place}</p> : null}
    {when ? <div className="thermal-meta"><span>Tanggal</span><span>{when}</span></div> : null}
    <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
  </header>;
}

function ReceiptSummary() {
  const { state, result } = useReceipt();
  const colors = identityMap(result.shares);
  const added = [
    !state.taxIncluded && hasFee(state.taxPct, state.taxAmount) ? feeLabel("PB1", state.taxPct) : "",
    !state.serviceIncluded && hasFee(state.servicePct, state.serviceAmount) ? feeLabel("Service", state.servicePct) : "",
  ].filter(Boolean);
  const status = added.length ? `+ ${added.join(" · ")}` : state.taxPct > 0 && state.taxIncluded ? "Sudah termasuk pajak" : "Belum termasuk pajak";
  return <section className="thermal-group-summary" aria-label="Ringkasan patungan">
    {result.shares.map((share) => <ReceiptLine key={share.id} label={share.name} feed="person" dot={colors.get(share.id)?.bg}>
      <span className="thermal-person-amount">{currency.format(share.rounded)}</span>
    </ReceiptLine>)}
    <p className="thermal-note">{status}</p>
    <GrandTotal value={result.roundedTotal} />
  </section>;
}

function ReceiptDetails() {
  const { result, expanded, onOpenChange, allOpen, toggleAll } = useReceipt();
  return <section className="thermal-details" aria-label="Rincian per orang">
    {result.shares.length ? <Button variant="link" className="thermal-details-toggle" onClick={toggleAll} aria-expanded={allOpen}>
      {allOpen ? "Tutup rincian" : "Lihat rincian"}
    </Button> : null}
    <Accordion type="multiple" value={[...expanded]} onValueChange={onOpenChange}>
      {result.shares.map((share) => <ReceiptPersonDetail key={share.id} share={share} />)}
    </Accordion>
  </section>;
}

function ReceiptPersonDetail({ share }: { share: PersonShare }) {
  const { state } = useReceipt();
  return <AccordionItem value={share.id} className="thermal-person">
    <AccordionTrigger className="thermal-line thermal-trigger thermal-total">
      <span className="thermal-person-name" title={share.name}>{share.name}</span><i aria-hidden="true" />
      <span className="thermal-person-amount">{currency.format(share.rounded)}</span>
    </AccordionTrigger>
    <AccordionContent className="thermal-detail-content">
      <p className="thermal-full-name">{share.name}</p>
      <div className="thermal-column-labels"><span>Item</span><span>Qty</span><span>Jumlah</span></div>
      {share.lines.map((line) => <div key={line.id} className="thermal-item">
        <span title={line.label}>{line.divisor > 1 ? <span className="thermal-fraction">1/{line.divisor} </span> : null}{line.label}</span>
        <span className="thermal-qty">{line.quantity}</span><span>{currency.format(line.amount)}</span>
      </div>)}
      <div className="thermal-breakdown">
        {share.discount > 0 ? <ReceiptLine label="Diskon" tone="secondary"><span>-{currency.format(Math.round(share.discount))}</span></ReceiptLine> : null}
        <ReceiptLine label="Subtotal" tone="secondary"><span>{currency.format(share.discount > 0 ? share.subtotal - share.discount : share.subtotal)}</span></ReceiptLine>
        {hasFee(state.servicePct, state.serviceAmount) ? <ReceiptLine label={feeLabel("Service", state.servicePct)} tone="secondary"><span>{currency.format(share.service)}</span></ReceiptLine> : null}
        {hasFee(state.taxPct, state.taxAmount) ? <ReceiptLine label={feeLabel("PB1", state.taxPct)} tone="secondary"><span>{currency.format(share.tax)}</span></ReceiptLine> : null}
      </div>
    </AccordionContent>
  </AccordionItem>;
}

function copyAccount(account: string) {
  navigator.clipboard.writeText(account.replace(/\D/g, "") || account).then(() => {
    toast("Nomor disalin", { duration: 2500 });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(8);
  }).catch(() => { /* The number stays on the paper if the browser blocks the clipboard. */ });
}

function ReceiptFooter() {
  const { state, result, href } = useReceipt();
  const destinations = state.destinations ?? [];
  return <footer className="thermal-footer">
    {result.payer ? <div className="thermal-meta"><span>Dibayar oleh</span><span className="thermal-payer" title={result.payer.name}>{result.payer.name}</span></div> : null}
    {destinations.length ? <div className="thermal-transfer">
      <p>Transfer ke</p>
      {destinations.map((destination) => <DestinationLine key={destination.id} destination={destination} copy={Boolean(href)} />)}
    </div> : null}
    {href ? <a className="thermal-digital-link" href={href}>Buka struk digital</a> : null}
    <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
    <div className="thermal-meta"><span>Struk</span><span className="thermal-receipt-id">#{state.receiptId}</span></div>
    <p className="thermal-thanks">Terima kasih<br />Sampai makan berikutnya.</p>
  </footer>;
}

function DestinationLine({ destination, copy }: { destination: Destination; copy: boolean }) {
  return <div className="thermal-destination">
    <p className="thermal-destination-method">{destinationLabel(destination.method)}</p>
    <p className="thermal-destination-account">{groupAccount(destination)}</p>
    {destination.holder ? <p className="thermal-destination-holder">a.n. {destination.holder}</p> : null}
    {copy ? <button type="button" className="thermal-copy" onClick={() => copyAccount(rekeningDigits(destination.account))}>Salin</button> : null}
  </div>;
}

function hasFee(pct: number, amount: number | undefined) {
  return pct > 0 || (amount ?? 0) > 0;
}

function feeLabel(name: string, pct: number) {
  return pct > 0 ? `${name} ${pct}%` : name;
}

function GrandTotal({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [landed, setLanded] = useState(false);
  const [snap, setSnap] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const land = (event: Event) => {
      setSnap((event as CustomEvent<{ roll?: boolean }>).detail?.roll === false);
      setLanded(true);
    };
    window.addEventListener("patungan-grand-total", land);
    return () => window.removeEventListener("patungan-grand-total", land);
  }, [reduced]);
  const shown = reduced || landed ? value : 0;
  return <motion.div className="thermal-line thermal-grand-total" data-feed="grand" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] as const }}>
    <span title="Grand total">Grand total</span><i aria-hidden="true" /><RollingNumber value={shown} duration={snap || reduced ? 0 : 0.3} label={currency.format(value)} className="thermal-amount" />
  </motion.div>;
}

function ReceiptLine({ label, children, feed, dot, tone = "primary" }: { label: string; children: ReactNode; feed?: "person"; dot?: string; tone?: "primary" | "secondary" }) {
  const role = feed === "person" ? " thermal-total" : tone === "secondary" ? " thermal-secondary" : "";
  return <div className={`thermal-line${role}`} data-feed={feed}>
    <span title={label}>{feed === "person" && dot ? <span className="thermal-avatar" style={{ background: dot }} aria-hidden="true" /> : null}{label}</span>
    <i aria-hidden="true" />{children}
  </div>;
}
