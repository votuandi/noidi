import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { listeningErrorGroupLabels } from "@/content/progress";
import { AdminPage } from "@/features/admin/components/admin-page";
import { StateNotice } from "@/features/admin/components/state-notice";
import { DeleteLearnerCard } from "@/features/admin/components/delete-learner-card";
import { getAdminLearnerDetail, type AdminLearnerDetail } from "@/features/admin/learners";
import { WeeklyCharts } from "@/features/progress/components/weekly-charts";

type Props = { params: Promise<{ id: string }> };
const copy = adminCopy.learnersPage;
const heading = "mb-4 font-display text-2xl font-bold text-ink";

function Account({ learner }: Pick<AdminLearnerDetail, "learner">) {
  const info = [
    [copy.columns.joinedAt, formatAdminDate(learner.joinedAt)],
    [copy.listen, learner.listenLevel],
    [copy.speak, learner.speakLevel],
    [copy.goal, learner.dailyMinutes === null ? null : `${learner.dailyMinutes} ${copy.minutes}`],
    [copy.timezone, learner.timezone],
    [copy.columns.lastActiveAt, learner.lastActiveDate?.split("-").reverse().join("/") ?? copy.never],
  ];
  return (
    <section className="rounded-2xl bg-mist p-5 sm:p-6">
      <h2 className={heading}>{copy.account}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <strong className="wrap-anywhere">{learner.email}</strong>
        {learner.isAdmin && (
          <span className="rounded-full bg-azure/10 px-3 py-1 text-sm text-azure">{copy.admin}</span>
        )}
        {learner.inactive3d && (
          <span className="rounded-full bg-warn/15 px-3 py-1 text-sm text-warn">{copy.inactive3d}</span>
        )}
      </div>
      <dl className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {info.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-medium tabular-nums">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <p className="flex gap-2 rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm text-ink-soft">
        <ShieldCheck aria-hidden className="size-5 shrink-0" />
        {copy.privacy}
      </p>
    </section>
  );
}

function delta(value: number | null) {
  return value === null ? "—" : `${value > 0 ? "+" : ""}${value}`;
}

function Progress({ summary }: Pick<AdminLearnerDetail, "summary">) {
  const { overview, weakPhonemes, topListeningErrors } = summary;
  const stats = [
    [copy.study, `${overview.minutesThisWeek} / ${overview.weeklyGoalMinutes} ${copy.minutes}`],
    [copy.lessons, copy.totals(overview.lessonsDoneThisWeek, overview.lessonsDoneTotal)],
    [copy.shadow, `${overview.sentencesShadowedThisWeek} ${copy.sentences}`],
    [copy.streak, `${overview.streakDays} ${copy.days}`],
  ];
  return (
    <>
      <section>
        <h2 className={heading}>{copy.week}</h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map(([label, value]) => (
            <div className="rounded-2xl bg-mist p-5" key={label}>
              <dt className="text-sm text-ink-soft">{label}</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="min-w-0">
        <h2 className={heading}>{copy.charts}</h2>
        {summary.hasAnyActivity ? (
          <WeeklyCharts weeks={summary.weeks} />
        ) : (
          <StateNotice>{copy.noActivity}</StateNotice>
        )}
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className={heading}>{copy.phonemes}</h2>
          {weakPhonemes.length ? (
            <ul className="grid gap-3 text-sm tabular-nums">
              {weakPhonemes.map((item) => (
                <li key={item.phoneme} className="rounded-2xl bg-mist p-5">
                  <strong className="text-lg">/{item.phoneme}/</strong>
                  <p>
                    {item.attempts} {copy.attempts} · {copy.average} {item.avgScore}
                  </p>
                  <p className="text-ink-soft">
                    {copy.delta} {delta(item.delta4w)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <StateNotice>{copy.noPhonemes}</StateNotice>
          )}
        </section>
        <section>
          <h2 className={heading}>{copy.errors}</h2>
          {topListeningErrors.length ? (
            <ul className="grid gap-3 text-sm tabular-nums">
              {topListeningErrors.map((item) => (
                <li key={item.group} className="rounded-2xl bg-mist p-5">
                  <strong className="text-lg">{listeningErrorGroupLabels[item.group]}</strong>
                  <p>
                    {item.totalErrors} {copy.mistakes} · {copy.correct}{" "}
                    {item.accuracyRate === null ? "—" : `${item.accuracyRate}%`}
                  </p>
                  <p className="text-ink-soft">
                    {copy.delta} {delta(item.delta4w)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <StateNotice>{copy.noErrors}</StateNotice>
          )}
        </section>
      </div>
    </>
  );
}

async function Detail({ params }: Props) {
  const { id } = await params;
  const result = await getAdminLearnerDetail(id);
  if (result.kind === "not-found") notFound();
  if (result.kind === "error")
    return (
      <StateNotice
        tone="error"
        action={
          <ButtonLink tone="mist" href={`/admin/learners/${id}`}>
            {adminCopy.reload}
          </ButtonLink>
        }
      >
        {adminCopy.databaseError}
      </StateNotice>
    );
  const { learner, summary, isSelf } = result.data;
  return (
    <div className="wrap-anywhere">
      <AdminPage
        title={learner.email}
        breadcrumb={[
          { label: adminCopy.admin, href: "/admin/dashboard" },
          { label: adminCopy.learners, href: "/admin/learners" },
          { label: learner.email },
        ]}
      >
        <Account learner={learner} />
        <Progress summary={summary} />
        <DeleteLearnerCard userId={learner.id} email={learner.email} isAdmin={learner.isAdmin} isSelf={isSelf} />
      </AdminPage>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense
      fallback={<div className="h-36 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />}
    >
      <Detail {...props} />
    </Suspense>
  );
}
