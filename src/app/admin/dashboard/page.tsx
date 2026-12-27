import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, CircleCheck, CircleDashed, LoaderCircle, TriangleAlert } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { buttonBase, buttonTones } from "@/components/ui/button-tones";
import { adminCopy } from "@/content/admin";
import { TestReminderCard } from "@/features/admin/components/test-reminder-card";
import { getAdminReminderStatsToday, getAdminCommuteStats, getAdminRecordingCleanupStatus, getAdminSpeechStats, getAdminTodaySessionStats, getListenPassCount, getLessonStatusCounts, getMonitoringLinks, listProductionLessons } from "@/features/admin/data";
import { computeCommuteSharePercent } from "@/features/commute/engine";
import { computeTodaySessionSharePercent } from "@/features/today/stats";
import { getAdminBetaMetrics } from "@/features/admin/learners";
import { AdminPage } from "@/features/admin/components/admin-page";
import { StateNotice } from "@/features/admin/components/state-notice";
import { StepBadge } from "@/features/admin/components/script-badge";
import { isEmptySystem } from "@/features/admin/lesson-status";

const codeClass = "rounded bg-mist px-1.5 text-sm";
const loading = <div className="h-28 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />;
const statuses = ["draft", "published", "archived"] as const;
const monitoringServices = ["posthog", "sentry"] as const;

async function SystemCounts() {
  const result = await getLessonStatusCounts();
  if (result.kind === "error") return (
    <StateNotice tone="error" action={<ButtonLink tone="mist" href="/admin/dashboard">{adminCopy.reload}</ButtonLink>}>
      {adminCopy.databaseError}
    </StateNotice>
  );
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-3">
        {statuses.map((status) => <li key={status} className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{adminCopy.statuses[status]}</p>
          <p className="mt-1 font-display text-4xl font-extrabold text-ink">{result.counts[status]}</p>
        </li>)}
      </ul>
      {isEmptySystem(result.counts) ? <p className="mt-4 text-sm text-ink-soft">{adminCopy.emptySystem}</p> : null}
    </>
  );
}

async function ListenPassCount() {
  const [beta, passes, commute, todaySessions] = await Promise.all([
    getAdminBetaMetrics(),
    getListenPassCount(),
    getAdminCommuteStats(),
    getAdminTodaySessionStats(),
  ]);
  if (
    beta.kind === "error" ||
    passes.kind === "error" ||
    commute.kind === "error" ||
    todaySessions.kind === "error"
  ) {
    return (
      <StateNotice
        tone="error"
        action={<ButtonLink tone="mist" href="/admin/dashboard">{adminCopy.reload}</ButtonLink>}
      >
        {adminCopy.databaseError}
      </StateNotice>
    );
  }
  const sharePercent = computeCommuteSharePercent(
    commute.data.commuteMinutes,
    commute.data.totalMinutes,
  );
  const todaySharePercent = computeTodaySessionSharePercent(
    todaySessions.data.todaySessions,
    todaySessions.data.totalSessions,
  );
  const todayMet = todaySharePercent !== null && todaySharePercent >= 70;
  const TodayIcon = todayMet ? CircleCheck : TriangleAlert;
  const { activeLearners7d, day7RetentionPercent, day7RetainedCount, day7EligibleCount, avgMinutes7d } = beta.data;
  const copy = adminCopy.betaMetrics;
  const met = day7RetentionPercent !== null && day7RetentionPercent >= 30;
  const Icon = met ? CircleCheck : TriangleAlert;
  const value = "mt-1 font-display text-4xl font-extrabold tabular-nums text-ink";
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-3">
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.active}</p>
          <p className={value}>{activeLearners7d}</p>
          <p className="mt-1 text-sm text-ink-soft">{copy.activeHint}</p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.retention}</p>
          {day7RetentionPercent === null ? (
            <p className="mt-1 font-display text-2xl font-bold text-ink">{copy.insufficient}</p>
          ) : (
            <>
              <p className={value}>{day7RetentionPercent}%</p>
              <p className={`flex items-center gap-1 text-sm font-semibold ${met ? "text-good" : "text-warn"}`}>
                <Icon aria-hidden className="size-4" />{met ? copy.met : copy.below}
              </p>
            </>
          )}
          <p className="mt-1 text-sm text-ink-soft tabular-nums">{copy.retentionHint(day7RetainedCount, day7EligibleCount)}</p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.average}</p>
          <p className={value}>{avgMinutes7d} {adminCopy.learnersPage.minutes}</p>
          <p className="mt-1 text-sm text-ink-soft">{copy.averageHint}</p>
        </li>
      </ul>
      <ul className="mt-4 grid gap-4 sm:grid-cols-3">
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{adminCopy.listenPasses7d}</p>
          <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
            {passes.count}
          </p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{adminCopy.commuteStats.label}</p>
          <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
            {commute.data.commuteMinutes} / {commute.data.totalMinutes}{" "}
            {adminCopy.commuteStats.minutesUnit}
          </p>
          <p className="mt-1 text-sm font-medium text-ink-soft">
            {adminCopy.commuteStats.shareLabel(sharePercent)}
          </p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{adminCopy.todaySessionStats.label}</p>
          {todaySharePercent === null ? (
            <p className="mt-1 font-display text-2xl font-bold text-ink">
              {adminCopy.todaySessionStats.insufficient}
            </p>
          ) : (
            <>
              <p className={value}>{todaySharePercent}%</p>
              <p className={`flex items-center gap-1 text-sm font-semibold ${todayMet ? "text-good" : "text-warn"}`}>
                <TodayIcon aria-hidden className="size-4" />
                {todayMet ? adminCopy.todaySessionStats.met : adminCopy.todaySessionStats.below}
              </p>
            </>
          )}
          <p className="mt-1 text-sm text-ink-soft tabular-nums">
            {adminCopy.todaySessionStats.ratioHint(
              todaySessions.data.todaySessions,
              todaySessions.data.totalSessions,
            )}
          </p>
        </li>
      </ul>
    </>
  );
}

async function SpeechScoringStats() {
  const result = await getAdminSpeechStats();
  if (result.kind === "error") {
    return (
      <StateNotice
        tone="error"
        action={<ButtonLink tone="mist" href="/admin/dashboard">{adminCopy.reload}</ButtonLink>}
      >
        {adminCopy.databaseError}
      </StateNotice>
    );
  }
  const { secondsToday, usersHitLimitToday, p95LatencyMs7d } = result.data;
  const formattedSeconds = Number.isInteger(secondsToday)
    ? String(secondsToday)
    : secondsToday.toFixed(1);
  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{adminCopy.speechStats.secondsToday}</p>
        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
          {formattedSeconds}
          {adminCopy.speechStats.secondsUnit}
        </p>
      </li>
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{adminCopy.speechStats.usersHitLimitToday}</p>
        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
          {usersHitLimitToday}
        </p>
      </li>
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{adminCopy.speechStats.p95Latency7d}</p>
        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
          {p95LatencyMs7d === null
            ? adminCopy.missing
            : `${p95LatencyMs7d}${adminCopy.speechStats.msUnit}`}
        </p>
      </li>
    </ul>
  );
}

const cleanupStatusView = {
  ok: { Icon: CircleCheck, tone: "text-good" },
  error: { Icon: TriangleAlert, tone: "text-bad" },
  running: { Icon: LoaderCircle, tone: "text-warn" },
  never: { Icon: CircleDashed, tone: "text-ink-soft" },
};
const cleanupTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

async function RecordingCleanupStatus() {
  const result = await getAdminRecordingCleanupStatus();
  if (result.kind === "error") {
    return (
      <StateNotice
        tone="error"
        action={<ButtonLink tone="mist" href="/admin/dashboard">{adminCopy.reload}</ButtonLink>}
      >
        {adminCopy.databaseError}
      </StateNotice>
    );
  }
  const run = result.data;
  const status = run?.status ?? "never";
  const { Icon, tone } = cleanupStatusView[status];
  const copy = adminCopy.recordingCleanup;
  const detail = run?.interrupted ? copy.interrupted : run?.errorMessage;
  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{copy.lastRun}</p>
        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-ink">
          {run ? <time dateTime={run.startedAt}>{cleanupTime.format(new Date(run.startedAt))}</time> : copy.statuses.never}
        </p>
      </li>
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{copy.deletedFiles}</p>
        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">{run?.deletedFiles ?? 0}</p>
      </li>
      <li className="rounded-2xl bg-mist p-5">
        <p className="text-sm text-ink-soft">{copy.status}</p>
        <p className={`mt-1 flex items-center gap-2 font-display text-2xl font-extrabold ${tone}`}>
          <Icon className="size-6 shrink-0" aria-hidden />
          {copy.statuses[status]}
        </p>
        {detail ? <p className="mt-1 line-clamp-2 text-sm break-words text-ink-soft">{detail}</p> : null}
      </li>
    </ul>
  );
}

async function Reminders() {
  const stats = await getAdminReminderStatsToday();
  if (!stats) return <StateNotice tone="error">{adminCopy.databaseError}</StateNotice>;
  return <TestReminderCard {...stats} />;
}

async function ProductionLessons() {
  const result = await listProductionLessons();
  if (result.kind === "unavailable") return <StateNotice>{adminCopy.localOnly}</StateNotice>;
  if (!result.data.length) return <StateNotice>{adminCopy.emptyProduction}<code className={codeClass}>{adminCopy.newCommand}</code>{adminCopy.period}</StateNotice>;
  return (
    <ul className="divide-y divide-ink/10 rounded-2xl border border-ink/10">
      {result.data.map((lesson) => <li key={lesson.slug} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link href={`/admin/lessons/${lesson.slug}`} className="inline-flex min-h-11 items-center font-semibold break-words text-ink hover:text-azure">{lesson.title ?? lesson.slug}</Link>
          <p className="text-sm break-words text-ink-soft">{lesson.slug}</p>
        </div>
        <StepBadge state={lesson.script} />
      </li>)}
    </ul>
  );
}

async function MonitoringLinks() {
  const links = await getMonitoringLinks();
  return <div className="flex flex-wrap gap-3">
    {monitoringServices.map((service) => links[service]
      ? <a key={service} href={links[service]} target="_blank" rel="noopener noreferrer"
          className={`${buttonBase} ${buttonTones.outlineInk}`}>
          {adminCopy[service]}<ArrowUpRight className="size-4" aria-hidden /><span className="sr-only">{adminCopy.newTab}</span>
        </a>
      : <p key={service} className="text-sm text-ink-soft">{adminCopy.missingMonitoring(adminCopy[service])}<code className={codeClass}>{adminCopy.monitoringEnv[service]}</code>{adminCopy.period}</p>)}
  </div>;
}

export default function DashboardPage() {
  return (
    <AdminPage title={adminCopy.dashboard} breadcrumb={[{ label: adminCopy.admin }]}>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.system}</h2><div className="mt-4"><Suspense fallback={loading}><SystemCounts /></Suspense></div></section>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.learners}</h2><div className="mt-4"><Suspense fallback={loading}><ListenPassCount /></Suspense></div></section>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.speechStats.heading}</h2><div className="mt-4"><Suspense fallback={loading}><SpeechScoringStats /></Suspense></div></section>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.recordingCleanup.heading}</h2><div className="mt-4"><Suspense fallback={loading}><RecordingCleanupStatus /></Suspense></div></section>
      <section>
        <h2 className="font-display text-2xl font-bold text-ink">{adminCopy.reminders.heading}</h2>
        <div className="mt-4"><Suspense fallback={loading}><Reminders /></Suspense></div>
      </section>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.production}</h2><div className="mt-4"><Suspense fallback={loading}><ProductionLessons /></Suspense></div></section>
      <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.monitoring}</h2><div className="mt-4"><Suspense fallback={loading}><MonitoringLinks /></Suspense></div></section>
    </AdminPage>
  );
}
