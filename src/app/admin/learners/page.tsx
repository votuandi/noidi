import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { adminCopy, formatAdminDate } from "@/content/admin";
import { AdminPage } from "@/features/admin/components/admin-page";
import { StateNotice } from "@/features/admin/components/state-notice";
import { LearnersTableClient } from "@/features/admin/components/learners-table-client";
import { listAdminAccountDeletionLogs, listAdminLearners } from "@/features/admin/learners";

type Props = { searchParams: Promise<{ deleted?: string | string[] }> };
const copy = adminCopy.learnersPage;
const loading = <div className="h-32 animate-pulse rounded-2xl bg-mist motion-reduce:animate-none" aria-hidden />;
const error = (
  <StateNotice
    tone="error"
    action={
      <ButtonLink tone="mist" href="/admin/learners">
        {adminCopy.reload}
      </ButtonLink>
    }
  >
    {adminCopy.databaseError}
  </StateNotice>
);

async function Learners({ searchParams }: Props) {
  const [learners, logs, { deleted }] = await Promise.all([
    listAdminLearners(),
    listAdminAccountDeletionLogs(),
    searchParams,
  ]);
  return (
    <div className="grid min-w-0 gap-6">
      {learners.kind === "error" ? (
        error
      ) : (
        <LearnersTableClient initialLearners={learners.data} deletedBanner={deleted === "1"} />
      )}
      <section className="grid gap-4">
        <h2 className="font-display text-2xl font-bold text-ink">{copy.history}</h2>
        {logs.kind === "error" ? (
          error
        ) : !logs.data.length ? (
          <StateNotice>{copy.noHistory}</StateNotice>
        ) : (
          <ul className="grid gap-3 text-sm text-ink-soft">
            {logs.data.map((log) => (
              <li key={log.id} className="grid gap-1 rounded-2xl bg-mist p-5 wrap-anywhere">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-ink">{log.targetEmailMasked}</strong>
                  <time className="tabular-nums" dateTime={log.deletedAt}>
                    {formatAdminDate(log.deletedAt)}
                  </time>
                </div>
                <p>
                  {copy.actor}: {log.actorEmail} · {copy.files(log.deletedFiles)}
                </p>
                {log.reason && (
                  <p>
                    {copy.reason}: {log.reason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <AdminPage
      title={adminCopy.learners}
      breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.learners }]}
    >
      <Suspense
        fallback={
          <>
            {loading}
            {loading}
          </>
        }
      >
        <Learners {...props} />
      </Suspense>
    </AdminPage>
  );
}
