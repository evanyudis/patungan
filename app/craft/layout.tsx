import { receiptFont } from "@/lib/receipt-font";

export default function CraftLayout({ children }: { children: React.ReactNode }) {
  return <div className={receiptFont.variable}>{children}</div>;
}
