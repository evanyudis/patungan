import Link from "next/link";
import { notFound } from "next/navigation";
import { CopySourceButton } from "@/components/app/copy-source-button";
import { craftEntries, getCraftEntry } from "@/lib/craft";
import { craftSource } from "@/lib/generated/craft-source";

export function generateStaticParams() {
  return craftEntries.map((entry) => ({ slug: entry.slug }));
}

export default async function CraftEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getCraftEntry(slug);
  if (!entry) notFound();
  const source = craftSource[entry.slug];

  return (
    <main className="safe-page safe-page-bottom mx-auto min-h-dvh w-full max-w-4xl">
      <Link href="/craft" className="text-sm font-medium text-[var(--accent-dark)]">
        Craft
      </Link>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="font-pixel text-sm text-[var(--muted)]">{entry.number} / {entry.date}</p>
          <h1 className="mt-2 text-5xl font-semibold leading-none text-balance">{entry.title}</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)] text-pretty">{entry.story}</p>
        </div>
        <CopySourceButton source={source} />
      </header>
      <section className="mt-8">
        <entry.Component />
      </section>
      <pre className="scroll-contained mt-6 max-h-[520px] overflow-auto rounded-[1.25rem] bg-[var(--ink)] p-4 text-sm leading-6 text-[var(--paper)]">
        <code>{source}</code>
      </pre>
    </main>
  );
}
