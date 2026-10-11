import Link from "next/link";
import { craftEntries } from "@/lib/craft";

export default function CraftPage() {
  return (
    <main className="safe-page safe-page-bottom mx-auto min-h-dvh w-full max-w-[760px]">
      <header className="mb-6">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent)]">
          Patungan
        </Link>
        <h1 className="mt-3 text-[34px] font-semibold leading-[40px] text-balance">Craft</h1>
        <p className="mt-2 max-w-md text-[17px] leading-6 text-[var(--muted)] text-pretty">Lima interaksi dari app, dipisah jadi komponen kecil dengan demo hidup dan source asli.</p>
      </header>
      <div className="group-list divide-y divide-[var(--line)] overflow-hidden">
        {craftEntries.map((entry) => (
          <Link key={entry.slug} href={`/craft/${entry.slug}`} className="grid gap-4 p-4 active:bg-[var(--fill)] motion-safe:transition-colors sm:grid-cols-[88px_1fr_180px]">
            <div className="font-monoish text-sm text-[var(--muted)]">{entry.number}</div>
            <div className="min-w-0">
              <h2 className="text-[19px] font-semibold leading-6">{entry.title}</h2>
              <p className="mt-1 text-sm leading-5 text-[var(--muted)] text-pretty">{entry.story}</p>
              <p className="mt-2 font-monoish text-xs text-[var(--muted)]">{entry.date}</p>
            </div>
            <div className="pointer-events-none relative hidden h-24 overflow-hidden rounded-[14px] bg-[var(--fill)] sm:block">
              <div className="absolute left-0 top-0 origin-top-left scale-[0.32]">
                <entry.Component />
              </div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
