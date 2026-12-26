import { Suspense } from "react";
import { adminCopy } from "@/content/admin";
import { placementCopy } from "@/content/placement";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminPlacementItems } from "@/features/placement/data";
import { AdminPage } from "@/features/admin/components/admin-page";
import { PlacementOverview } from "@/features/admin/components/placement-overview";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";

export const metadata = {
  title: `${placementCopy.admin.title} · ${adminCopy.metadataTitle}`,
};

async function PlacementContent() {
  const admin = await requireAdmin("/admin/placement");
  let items: Awaited<ReturnType<typeof listAdminPlacementItems>> | null = null;
  try {
    items = await listAdminPlacementItems(admin);
  } catch {
    items = null;
  }

  return (
    <AdminPage
      title={placementCopy.admin.title}
      breadcrumb={[
        { label: placementCopy.admin.breadcrumbRoot, href: "/admin/dashboard" },
        { label: placementCopy.admin.title },
      ]}
    >
      {items ? (
        <PlacementOverview initialItems={items} />
      ) : (
        <StateNotice
          tone="error"
          action={
            <ButtonLink tone="mist" href="/admin/placement">
              {adminCopy.reload}
            </ButtonLink>
          }
        >
          {adminCopy.databaseError}
        </StateNotice>
      )}
    </AdminPage>
  );
}

export default function AdminPlacementPage() {
  return (
    <Suspense
      fallback={
        <div
          className="h-40 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none"
          aria-hidden
        />
      }
    >
      <PlacementContent />
    </Suspense>
  );
}
