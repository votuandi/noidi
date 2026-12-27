import { Suspense } from "react";
import { Headphones, LibraryBig, ShieldAlert } from "lucide-react";
import { commuteCopy } from "@/content/commute";
import { libraryCopy } from "@/content/library";
import { placementCopy } from "@/content/placement";
import { listLibrary } from "@/features/library/data";
import { LibraryBrowser } from "@/features/library/components/library-browser";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";
import { authCopy } from "@/content/auth";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";

type SearchParams = Promise<{ notice?: string | string[] }>;

async function LibraryNotice({ searchParams }: { searchParams: SearchParams }) {
  await requireUser("/library");
  const { notice } = await searchParams;
  return notice === "no-admin" ? <p role="status" className="mb-6 flex items-start gap-3 rounded-2xl border-2 border-tangerine bg-white p-4 text-base text-ink"><ShieldAlert className="size-5 shrink-0 text-tangerine" aria-hidden />{authCopy.app.noAdmin}</p> : null;
}

export const metadata = { title: "Thư viện – NóiĐi" };

function LibrarySkeleton() {
  return <><p className="sr-only" role="status">{libraryCopy.loading}</p>
    <div aria-hidden className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(n => <div key={n} className="h-44 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />)}</div></>;
}

async function LibraryList() {
  const user = await requireUser("/library");
  const [result, profile] = await Promise.all([
    listLibrary(user.id),
    withUser(user, (db) =>
      db.one<{ onboarding_completed_at: string | null }>(
        "select onboarding_completed_at from public.profile where user_id = $1",
        [user.id],
      ),
    ).catch(() => null),
  ]);

  const showOnboardingInvite = !profile?.onboarding_completed_at;
  const inviteBanner = showOnboardingInvite ? (
    <section className="mt-6 flex flex-col gap-4 rounded-3xl border border-azure/20 bg-mist p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div>
        <h2 className="font-display text-xl font-bold text-ink">
          {placementCopy.libraryInvite.title}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">{placementCopy.libraryInvite.body}</p>
      </div>
      <div className="shrink-0">
        <ButtonLink tone="blue" href="/onboarding">
          {placementCopy.libraryInvite.cta}
        </ButtonLink>
      </div>
    </section>
  ) : null;

  if (result.kind === "error") return <>{inviteBanner}<div className="mt-8"><StateNotice tone="error" action={<ButtonLink tone="mist" href="/library">{libraryCopy.reload}</ButtonLink>}>{libraryCopy.loadError}</StateNotice></div></>;
  if (!result.lessons.length) return <>{inviteBanner}<div className="mt-8 flex flex-col items-start gap-4 rounded-3xl bg-mist p-6 sm:p-8">
    <LibraryBig className="size-10 text-azure" aria-hidden />
    <h2 className="font-display text-2xl font-bold text-ink">{libraryCopy.noLessonsTitle}</h2>
    <p className="text-base text-ink-soft">{libraryCopy.noLessonsBody}</p>
  </div></>;
  return <>{inviteBanner}<LibraryBrowser lessons={result.lessons} /></>;
}

export default function LibraryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Suspense fallback={null}><LibraryNotice searchParams={searchParams} /></Suspense>
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{libraryCopy.title}</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft">{libraryCopy.intro}</p>
        </div>
        <div className="shrink-0">
          <ButtonLink tone="blue" href="/commute">
            <Headphones className="size-4" aria-hidden />
            {commuteCopy.entryButton}
          </ButtonLink>
        </div>
      </div>
      <Suspense fallback={<LibrarySkeleton />}><LibraryList /></Suspense>
    </>
  );
}
