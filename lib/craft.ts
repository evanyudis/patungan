import { AddPersonFlow } from "@/components/craft/add-person-flow";
import { AssigningChipsDemo } from "@/components/craft/assigning-chips";
import { ReceiptPrinterDemo } from "@/components/craft/receipt-printer";
import { LunasStampDemo } from "@/components/craft/lunas-stamp";
import { RollingNumberDemo } from "@/components/craft/rolling-number";

export const craftEntries = [
  {
    slug: "receipt-printer",
    number: "01",
    title: "Receipt printer",
    date: "2026-10-12",
    story: "Struk keluar dari slot, lalu bisa digeser tanpa menggerakkan printernya.",
    Component: ReceiptPrinterDemo,
  },
  {
    slug: "rolling-number",
    number: "02",
    title: "Angka bergulir",
    date: "2026-10-12",
    story: "Jumlah berubah tanpa loncat, jadi mata tetap tahu angka mana yang baru bergerak.",
    Component: RollingNumberDemo,
  },
  {
    slug: "assigning-chips",
    number: "03",
    title: "Chip meluncur",
    date: "2026-10-12",
    story: "Tap nama, lalu chip pindah ke item dengan gerak yang menjelaskan kepemilikan.",
    Component: AssigningChipsDemo,
  },
  {
    slug: "lunas-stamp",
    number: "04",
    title: "Lunas stamp",
    date: "2026-10-12",
    story: "Cap lunas menandai yang sudah bayar tanpa memindahkan bagian mereka.",
    Component: LunasStampDemo,
  },
  {
    slug: "add-person-flow",
    number: "05",
    title: "Add person",
    date: "2026-10-12",
    story: "Orang baru masuk lembut, bisa diswipe keluar, lalu masih ada undo kalau salah hapus.",
    Component: AddPersonFlow,
  },
] as const;

export type CraftSlug = (typeof craftEntries)[number]["slug"];

export function getCraftEntry(slug: string) {
  return craftEntries.find((entry) => entry.slug === slug);
}
