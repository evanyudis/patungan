"use client";

import { QRCodeSVG } from "qrcode.react";
import { LunasStamp } from "@/components/craft/lunas-stamp";
import { RollingNumber } from "@/components/craft/rolling-number";
import { currency, type SplitResult, type SplitState } from "@/lib/split";

export function PrintedReceipt({ state, result, href, onPaidChange }: {
  state: SplitState;
  result: SplitResult;
  href: string;
  onPaidChange: (id: string, paid: boolean) => void;
}) {
  const date = state.printedAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.printedAt)) : "";
  return (
    <>
      <header className="thermal-header">
        <h1>PATUNGAN</h1>
        {state.eventName ? <p>{state.eventName}</p> : null}
        <p>{date}</p>
        <p>#{state.receiptId}</p>
      </header>
      {result.shares.map((share) => (
        <section key={share.id} className="thermal-person" aria-label={`Bagian ${share.name}`}>
          <div className="thermal-person-heading"><h2>{share.name}</h2><LunasStamp paid={share.paid} onChange={(paid) => onPaidChange(share.id, paid)} aria-label={`${share.paid ? "Batalkan lunas" : "Tandai lunas"} untuk ${share.name}`} /></div>
          <div className="thermal-column-labels"><span>Pesanan</span><span>Qty</span><span>Bagian</span></div>
          {share.lines.map((line) => (
            <div key={line.id} className="thermal-item">
              <span>{line.divisor > 1 ? `${line.divisor === 2 ? "½" : line.divisor === 4 ? "¼" : `1/${line.divisor}`} ` : ""}{line.label}</span>
              <span>{line.quantity}</span>
              <span>{currency.format(line.amount)}</span>
            </div>
          ))}
          <div className="thermal-breakdown">
            <ReceiptLine label="Subtotal" amount={share.subtotal} />
            {state.servicePct > 0 ? <ReceiptLine label={`Service ${state.servicePct}%${state.serviceIncluded ? " (termasuk)" : ""}`} amount={share.service} /> : null}
            {state.taxPct > 0 ? <ReceiptLine label={`PB1 ${state.taxPct}%${state.taxIncluded ? " (termasuk)" : ""}`} amount={share.tax} /> : null}
            <p className="thermal-note">{state.taxPct === 0 ? "Belum termasuk pajak" : state.taxIncluded ? "Sudah termasuk pajak" : "Pajak ditambahkan di atas harga menu"}</p>
            {state.servicePct > 0 && state.serviceIncluded ? <p className="thermal-note">Sudah termasuk service</p> : null}
            {share.id === result.payer.id && result.remainder > 0 ? <ReceiptLine label="Pembulatan" amount={result.remainder} plus /> : null}
          </div>
          <div className="thermal-line thermal-total"><span>Total {share.name}</span><i /><RollingNumber value={share.rounded} className="shrink-0 justify-end text-base" /></div>
        </section>
      ))}
      <footer className="thermal-footer">
        <div className="thermal-line thermal-grand-total"><span>Grand total</span><i /><RollingNumber value={result.roundedTotal} className="shrink-0 justify-end text-xl" /></div>
        <div className="thermal-line"><span>Dibayar oleh</span><i /><strong>{result.payer.name}</strong></div>
        <ReceiptLine label="Pembulatan" amount={result.remainder} plus />
        <p className="thermal-note">Setiap bagian dibulatkan ke bawah. Sisa masuk ke {result.payer.name}.</p>
        {href ? <>
          {/* shortcut: large bills exceed one QR, compress state further if this becomes common. */}
          {href.length <= 2900 ? <QRCodeSVG value={href} level="L" size={220} marginSize={4} title="Pindai untuk membuka struk Patungan" className="thermal-qr" /> : <p className="thermal-note">Struk panjang. Gunakan Bagikan struk untuk mengirim link.</p>}
          <a className="thermal-digital-link" href={href}>Buka struk digital · #{state.receiptId}</a>
        </> : null}
        <p className="thermal-thanks">Sampai makan berikutnya.</p>
      </footer>
    </>
  );
}

function ReceiptLine({ label, amount, plus = false }: { label: string; amount: number; plus?: boolean }) {
  return <div className="thermal-line"><span>{label}</span><i /><span>{plus ? "+" : ""}{currency.format(amount)}</span></div>;
}
