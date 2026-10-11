import { AddPersonFlow } from "@/components/craft/add-person-flow";
import { AssigningChips } from "@/components/craft/assigning-chips";
import { PaidButtonDemo } from "@/components/craft/paid-button";
import { RollingNumberDemo } from "@/components/craft/rolling-number";
import { TearReceipt } from "@/components/craft/tear-receipt";

export const craftEntries = [
  {
    slug: "tear-receipt",
    number: "01",
    title: "Struk sobek",
    date: "2026-10-12",
    story: "Biar hasil patungan terasa seperti struk yang benar-benar bisa disobek dari meja.",
    Component: TearReceipt,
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
    Component: AssigningChips,
  },
  {
    slug: "paid-button",
    number: "04",
    title: "Tombol Lunas",
    date: "2026-10-12",
    story: "Satu tombol kecil untuk momen selesai: tekan, centang tergambar, dan beres.",
    Component: PaidButtonDemo,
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
