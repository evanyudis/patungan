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
    <main className="safe-page pb-12 mx-auto min-h-dvh w-full max-w-[760px]">
      <Link href="/craft" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--primary)]">
        Craft
      </Link>
      <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-numeric text-sm text-[var(--muted-foreground)]">{entry.number} / {entry.date}</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-[40px] text-balance">{entry.title}</h1>
          <p className="mt-2 max-w-xl text-[17px] leading-6 text-[var(--muted-foreground)] text-pretty">{entry.story}</p>
        </div>
        <CopySourceButton source={source} />
      </header>
      <section className="mt-6">
        <entry.Component />
      </section>
      <pre className="mt-5 max-h-[520px] overflow-auto rounded-[16px] bg-[var(--foreground)] p-4 text-sm leading-6 text-white">
        <code>{source}</code>
      </pre>
    </main>
  );
}
