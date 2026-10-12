import { AddPersonFlow } from "@/components/craft/add-person-flow";
import { AssigningChipsDemo } from "@/components/craft/assigning-chips";
import { LunasTearRowDemo } from "@/components/craft/lunas-tear-row";
import { PaidButtonDemo } from "@/components/craft/paid-button";
import { RollingNumberDemo } from "@/components/craft/rolling-number";

export const craftEntries = [
  {
    slug: "lunas-tear-row",
    number: "01",
    title: "Lunas tear-off row",
    date: "2026-10-12",
    story: "Baris yang sudah lunas sobek turun dari struk, lalu bisa dijahit balik tanpa kehilangan urutan.",
    Component: LunasTearRowDemo,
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
