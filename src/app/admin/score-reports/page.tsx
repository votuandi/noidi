import { Suspense } from "react";
import type { Metadata } from "next";
import { adminCopy } from "@/content/admin";
import {
  getAdminScoreReportDetail,
  listAdminScoreReports,
} from "@/features/admin/score-reports";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ScoreReportsClient } from "@/features/admin/components/score-reports-client";

export const metadata: Metadata = {
  title: adminCopy.scoreReportsPage.metadataTitle,
};

const loading = (
  <div className="flex flex-col gap-6" aria-hidden>
    <div className="h-28 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
      <div className="h-96 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
      <div className="h-[32rem] animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    </div>
  </div>
);

async function ScoreReportsContent() {
  const reports = await listAdminScoreReports();
  const initialDetail =
    reports.length > 0 ? await getAdminScoreReportDetail(reports[0].id) : null;

  return (
    <ScoreReportsClient
      initialReports={reports}
      initialDetail={initialDetail}
    />
  );
}

export default function AdminScoreReportsPage() {
  return (
    <AdminPage
      title={adminCopy.scoreReportsPage.title}
      breadcrumb={[
        { label: adminCopy.admin, href: "/admin/dashboard" },
        { label: adminCopy.scoreReports },
      ]}
    >
      <Suspense fallback={loading}>
        <ScoreReportsContent />
      </Suspense>
    </AdminPage>
  );
}
