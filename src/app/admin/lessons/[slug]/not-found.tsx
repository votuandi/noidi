import { ButtonLink } from "@/components/button-link";
import { adminCopy } from "@/content/admin";
import { AdminPage } from "@/features/admin/components/admin-page";
import { StateNotice } from "@/features/admin/components/state-notice";

export default function LessonNotFound() {
  return (
    <AdminPage title={adminCopy.lessonNotFoundTitle} breadcrumb={[
      { label: adminCopy.admin, href: "/admin/dashboard" },
      { label: adminCopy.lessons, href: "/admin/lessons" },
      { label: adminCopy.lessonNotFoundTitle },
    ]}>
      <StateNotice action={<ButtonLink tone="mist" href="/admin/lessons">{adminCopy.backToLessons}</ButtonLink>}>
        {adminCopy.lessonNotFoundDescription}
      </StateNotice>
    </AdminPage>
  );
}
