import { Suspense } from "react";
import { LibraryBig, ShieldAlert } from "lucide-react";
import { authCopy } from "@/content/auth";
import { requireUser } from "@/lib/auth/session";

type SearchParams = Promise<{ notice?: string | string[] }>;

async function LibraryNotice({ searchParams }: { searchParams: SearchParams }) {
  await requireUser("/library");
  const { notice } = await searchParams;
  return notice === "no-admin" ? <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border-2 border-tangerine bg-white p-4 text-base text-ink"><ShieldAlert className="size-5 shrink-0 text-tangerine" aria-hidden />{authCopy.app.noAdmin}</p> : null;
}

export default function LibraryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Suspense fallback={null}><LibraryNotice searchParams={searchParams} /></Suspense>
      <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{authCopy.app.library}</h1>
      <div className="mt-8 flex max-w-2xl flex-col gap-4 rounded-3xl bg-mist p-6 sm:p-8">
        <LibraryBig className="size-10 text-azure" aria-hidden />
        <h2 className="font-display text-2xl font-bold text-ink">{authCopy.app.libraryTitle}</h2>
        <p className="text-base text-ink-soft">{authCopy.app.libraryDescription}</p>
      </div>
    </>
  );
}
