import { adminCopy } from "@/content/admin";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ButtonLink } from "@/features/admin/components/button-link";
import { StateNotice } from "@/features/admin/components/state-notice";

export default function SystemLessonNotFound() {
  return <AdminPage title={adminCopy.review.notFound} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons?group=system" }]}>
    <StateNotice action={<ButtonLink tone="mist" href="/admin/lessons?group=system">{adminCopy.review.back}</ButtonLink>}>{adminCopy.review.notFound}</StateNotice>
  </AdminPage>;
}
