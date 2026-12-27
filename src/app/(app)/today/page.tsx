import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { todayCopy } from "@/content/today";
import { StateNotice } from "@/features/admin/components/state-notice";
import { TodayDashboard } from "@/features/today/components/today-dashboard";
import { getTodayData } from "@/features/today/data";
import { requireUser } from "@/lib/auth/session";

export const metadata = {
  title: todayCopy.metadataTitle,
};

function TodaySkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-36 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
        <div className="h-36 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      </div>
      <div className="h-56 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-40 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
        <div className="h-40 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      </div>
    </div>
  );
}

async function TodayContent() {
  const user = await requireUser("/today");
  const result = await getTodayData(user);

  if (result.kind === "error") {
    return (
      <StateNotice
        tone="error"
        action={
          <ButtonLink tone="mist" href="/today">
            {todayCopy.error.retry}
          </ButtonLink>
        }
      >
        <p className="font-semibold text-ink">{todayCopy.error.title}</p>
        <p className="mt-1 text-sm text-ink-soft">{todayCopy.error.body}</p>
      </StateNotice>
    );
  }

  return <TodayDashboard data={result.data} />;
}

export default function TodayPage() {
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">
          {todayCopy.heading}
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft">
          {todayCopy.subtitle}
        </p>
      </header>

      <Suspense fallback={<TodaySkeleton />}>
        <TodayContent />
      </Suspense>
    </div>
  );
}
