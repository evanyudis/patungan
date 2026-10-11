import Link from "next/link";
import { craftEntries } from "@/lib/craft";

export default function CraftPage() {
  return (
    <main className="safe-page safe-page-bottom mx-auto min-h-dvh w-full max-w-6xl">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
        <div>
          <Link href="/" className="text-sm font-medium text-[var(--accent-dark)]">
            Patungan
          </Link>
          <h1 className="mt-3 max-w-[10ch] text-5xl font-semibold leading-[0.95] text-balance md:text-7xl">Craft kecil yang bisa dicomot.</h1>
        </div>
        <p className="max-w-sm text-sm leading-6 text-[var(--muted)] text-pretty">Lima interaksi dari mini app, masing-masing dipisah jadi komponen sendiri dan bisa disalin.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        {craftEntries.map((entry) => (
          <Link key={entry.slug} href={`/craft/${entry.slug}`} className="hover-lift rounded-[1.75rem] bg-[var(--paper)] p-4 shadow-[var(--surface-shadow)] active:scale-[0.99] motion-safe:transition-[transform,box-shadow] motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-pixel text-sm text-[var(--muted)]">{entry.number}</span>
              <span className="font-pixel text-xs text-[var(--muted)]">{entry.date}</span>
            </div>
            <div className="pointer-events-none">
              <entry.Component />
            </div>
            <h2 className="mt-4 text-2xl font-semibold">{entry.title}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)] text-pretty">{entry.story}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
