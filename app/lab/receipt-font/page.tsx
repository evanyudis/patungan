import Link from "next/link";
import { VT323, Courier_Prime, Space_Mono, IBM_Plex_Mono } from "next/font/google";
import { receiptFont } from "@/lib/receipt-font";
import { PrintedReceipt } from "@/components/app/printed-receipt";
import { calculateSplit, type SplitState } from "@/lib/split";

const vt323 = VT323({ weight: "400", subsets: ["latin"], variable: "--font-receipt", display: "swap", preload: false });
const courier = Courier_Prime({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-receipt", display: "swap", preload: false });
const space = Space_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-receipt", display: "swap", preload: false });
const plex = IBM_Plex_Mono({ weight: ["400", "600"], subsets: ["latin"], variable: "--font-receipt", display: "swap", preload: false });

const candidates = [
  { name: "VT323", font: vt323, note: "Karakter terminal yang ramping." },
  { name: "DotGothic16", font: receiptFont, note: "Pilihan app. Bentuk raster paling dekat dengan cetak POS." },
  { name: "Courier Prime", font: courier, note: "Mirip mesin tik, dengan serif." },
  { name: "Space Mono", font: space, note: "Geometris dan lebih lebar." },
  { name: "IBM Plex Mono", font: plex, note: "Rapi dan mudah dibaca, lebih halus dari tinta POS." },
];

const sample: SplitState = {
  mode: "perItem", total: 0, taxPct: 10, servicePct: 5, payerId: "evan",
  taxIncluded: false, serviceIncluded: false,
  eventName: "Makan malam · Senayan", printedAt: "2026-10-12T12:30:00.000Z", receiptId: "LAB-012",
  people: [{ id: "evan", name: "Evan Yudistira dengan nama panjang" }, { id: "dita", name: "Dita" }],
  items: [
    { id: "nasi", label: "Nasi goreng kampung dengan telur", amount: 45000, quantity: 2, people: ["evan", "dita"] },
    { id: "teh", label: "Es teh", amount: 12000, quantity: 1, people: ["evan"] },
  ],
};

export default function ReceiptFontLab() {
  const result = calculateSplit(sample);
  return (
    <main className="safe-page mx-auto max-w-[1200px] pb-12">
      <Link href="/craft/receipt-printer" className="inline-flex min-h-11 items-center text-[12px] text-[var(--primary)]">Kembali ke printer</Link>
      <h1 className="step-title mt-4">Font struk</h1>
      <p className="mt-2 max-w-xl text-[15px] text-[var(--muted-foreground)]">Struk yang sama dalam lima font. Angka minimal 16px, total 20px, tanpa mengubah hitungan.</p>
      <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-10">
        {candidates.map(({ name, font, note }) => (
          <section key={name} className={font.variable}>
            <h2 className="text-[19px] font-semibold">{name}{name === "DotGothic16" ? " · Default" : ""}</h2>
            <p className="mb-4 mt-1 min-h-10 text-[12px] text-[var(--muted-foreground)]">{note}</p>
            <div className="thermal-paper mx-auto max-w-[390px]"><PrintedReceipt state={sample} result={result} href="https://patungan-silk.vercel.app" /></div>
          </section>
        ))}
      </div>
    </main>
  );
}
