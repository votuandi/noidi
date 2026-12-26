import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { progressCopy } from "@/content/progress";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ProgressDashboard } from "@/features/progress/components/progress-dashboard";
import { getLearnerProgress } from "@/features/progress/data";
import { requireUser } from "@/lib/auth/session";

export const metadata = {
  title: progressCopy.metadataTitle,
};

type SearchParams = Promise<{ phoneme?: string | string[] }>;

function ProgressSkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
        <div className="h-64 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      </div>
    </div>
  );
}

async function ProgressContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("/progress");
  const [result, params] = await Promise.all([getLearnerProgress(user), searchParams]);

  if (result.kind === "error") {
    return (
      <StateNotice
        tone="error"
        action={
          <ButtonLink href="/progress" tone="mist">
            {progressCopy.error.retry}
          </ButtonLink>
        }
      >
        <p className="font-semibold">{progressCopy.error.title}</p>
        <p className="mt-1 text-sm text-ink-soft">{progressCopy.error.description}</p>
      </StateNotice>
    );
  }

  const rawPhoneme = Array.isArray(params.phoneme) ? params.phoneme[0] : params.phoneme;
  const initialPhoneme = typeof rawPhoneme === "string" ? rawPhoneme.trim() : null;

  return <ProgressDashboard data={result.data} initialPhoneme={initialPhoneme} />;
}

export default function ProgressPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">
          {progressCopy.pageTitle}
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft">
          {progressCopy.pageSubtitle}
        </p>
      </div>

      <Suspense fallback={<ProgressSkeleton />}>
        <ProgressContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
