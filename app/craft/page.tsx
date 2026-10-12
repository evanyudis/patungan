import Link from "next/link";
import { CopySourceButton } from "@/components/app/copy-source-button";
import { craftSource } from "@/lib/generated/craft-source";
import { craftEntries } from "@/lib/craft";

export default function CraftPage() {
  return (
    <main className="safe-page pb-12 mx-auto min-h-dvh w-full max-w-[760px]">
      <header className="mb-6">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--primary)]">
          Patungan
        </Link>
        <h1 className="mt-3 text-[34px] font-semibold leading-[40px] text-balance">Craft</h1>
        <p className="mt-2 max-w-md text-[17px] leading-6 text-[var(--muted-foreground)] text-pretty">Empat interaksi dari app, dipisah jadi komponen kecil dengan demo hidup dan source asli.</p>
      </header>
      <div className="space-y-10">
        {craftEntries.map((entry) => (
          <article key={entry.slug} className="border-t border-[var(--border)] pt-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-numeric text-[13px] text-[var(--muted-foreground)]">{entry.number} / <time dateTime={entry.date}>{entry.date}</time></p>
                <Link href={`/craft/${entry.slug}`} className="inline-flex min-h-11 items-center">
                  <h2 className="text-[19px] font-semibold leading-6">{entry.title}</h2>
                </Link>
              </div>
              <CopySourceButton source={craftSource[entry.slug]} />
            </div>
            <p className="mb-4 text-sm leading-5 text-[var(--muted-foreground)]">{entry.story}</p>
            <entry.Component />
          </article>
        ))}
      </div>
    </main>
  );
}
