"use client";

import { QRCodeSVG } from "qrcode.react";
import { RollingNumber } from "@/components/craft/rolling-number";
import { currency, type SplitResult, type SplitState } from "@/lib/split";

export function PrintedReceipt({ state, result, href }: {
  state: SplitState;
  result: SplitResult;
  href: string;
}) {
  const date = state.printedAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.printedAt)) : "";
  return (
    <>
      <header className="thermal-header">
        <h1>PATUNGAN</h1>
        {state.eventName ? <p>{state.eventName}</p> : null}
        <p>{date}</p>
        <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
      </header>
      {result.shares.map((share) => (
        <section key={share.id} className="thermal-person" aria-label={`Bagian ${share.name}`}>
          <h2 title={share.name}>{share.name}</h2>
          <div className="thermal-column-labels"><span>ITEM</span><span>QTY</span><span>JUMLAH</span></div>
          {share.lines.map((line) => (
            <div key={line.id} className="thermal-item">
              <span title={line.label}>{line.divisor > 1 ? `${line.divisor === 2 ? "½" : line.divisor === 4 ? "¼" : `1/${line.divisor}`} ` : ""}{line.label}</span>
              <span>{line.quantity}</span>
              <span>{currency.format(line.amount)}</span>
            </div>
          ))}
          <div className="thermal-breakdown">
            <ReceiptLine label="SUBTOTAL" amount={share.subtotal} />
            {state.servicePct > 0 ? <ReceiptLine label={`SERVICE ${state.servicePct}%`} amount={share.service} /> : null}
            {state.taxPct > 0 ? <ReceiptLine label={`PB1 ${state.taxPct}%`} amount={share.tax} /> : null}
            <p className="thermal-note">{state.taxPct === 0 ? "BELUM TERMASUK PAJAK" : state.taxIncluded ? "SUDAH TERMASUK PAJAK" : "BELUM TERMASUK PAJAK — DITAMBAHKAN DI ATAS HARGA MENU"}</p>
            {state.servicePct > 0 && state.serviceIncluded ? <p className="thermal-note">SUDAH TERMASUK SERVICE</p> : null}
            {share.id === result.payer.id && result.remainder > 0 ? <ReceiptLine label="PEMBULATAN" amount={result.remainder} plus /> : null}
          </div>
          <div className="thermal-line thermal-total"><span>TOTAL</span><i /><RollingNumber value={share.rounded} className="thermal-amount" /></div>
          <div className="thermal-divider" aria-hidden="true" />
        </section>
      ))}
      <footer className="thermal-footer">
        <div className="thermal-line thermal-grand-total"><span>GRAND TOTAL</span><i /><RollingNumber value={result.roundedTotal} className="thermal-amount" /></div>
        <div className="thermal-line"><span>DIBAYAR OLEH</span><i /><span className="thermal-payer" title={result.payer.name}>{result.payer.name}</span></div>
        <ReceiptLine label="PEMBULATAN" amount={result.remainder} plus />
        <p className="thermal-note">Setiap bagian dibulatkan ke bawah. Sisa masuk ke {result.payer.name}.</p>
        {href ? <>
          {/* shortcut: large bills exceed one QR, compress state further if this becomes common. */}
          {href.length <= 2900 ? <QRCodeSVG value={href} level="L" size={220} marginSize={4} title="Pindai untuk membuka struk Patungan" className="thermal-qr" /> : <p className="thermal-note">Struk panjang. Gunakan Bagikan struk untuk mengirim link.</p>}
          <a className="thermal-digital-link" href={href}>Buka struk digital</a>
        </> : null}
        <div className="thermal-divider thermal-divider-double" aria-hidden="true" />
        <p className="thermal-receipt-id">#{state.receiptId}</p>
        <p className="thermal-thanks">TERIMA KASIH<br />SAMPAI MAKAN BERIKUTNYA.</p>
      </footer>
    </>
  );
}

function ReceiptLine({ label, amount, plus = false }: { label: string; amount: number; plus?: boolean }) {
  return <div className="thermal-line"><span>{label}</span><i /><span>{plus ? "+" : ""}{currency.format(amount)}</span></div>;
}
