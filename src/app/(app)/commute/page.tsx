import { Suspense } from "react";
import { Headphones } from "lucide-react";
import { commuteCopy } from "@/content/commute";
import { ButtonLink } from "@/features/admin/components/button-link";
import { StateNotice } from "@/features/admin/components/state-notice";
import { CommutePlayer } from "@/features/commute/components/commute-player";
import { getCommutePlaylist } from "@/features/commute/data";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: commuteCopy.pageTitle };

function CommuteSkeleton() {
  return (
    <>
      <p className="sr-only" role="status">
        {commuteCopy.loading}
      </p>
      <div aria-hidden className="mt-6 space-y-6">
        <div className="h-28 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
        <div className="h-80 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
        <div className="h-48 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      </div>
    </>
  );
}

async function CommuteContent() {
  const user = await requireUser("/commute");
  const result = await getCommutePlaylist(user.id);

  if (result.kind === "error") {
    return (
      <div className="mt-6">
        <StateNotice
          tone="error"
          action={
            <ButtonLink tone="mist" href="/commute">
              {commuteCopy.reload}
            </ButtonLink>
          }
        >
          {commuteCopy.loadError}
        </StateNotice>
      </div>
    );
  }

  if (result.data.tracks.length === 0) {
    return (
      <div className="mt-6 flex flex-col items-start gap-4 rounded-3xl bg-mist p-6 sm:p-8">
        <Headphones className="size-10 text-azure" aria-hidden />
        <h2 className="font-display text-2xl font-bold text-ink">{commuteCopy.emptyTitle}</h2>
        <p className="text-base text-ink-soft">{commuteCopy.emptyBody}</p>
        <ButtonLink tone="blue" href="/library">
          {commuteCopy.backToLibrary}
        </ButtonLink>
      </div>
    );
  }

  return (
    <CommutePlayer
      tracks={result.data.tracks}
      initialDailyGoal={result.data.dailyGoal}
    />
  );
}

export default function CommutePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">
        {commuteCopy.title}
      </h1>
      <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft">
        {commuteCopy.intro}
      </p>
      <Suspense fallback={<CommuteSkeleton />}>
        <CommuteContent />
      </Suspense>
    </div>
  );
}
