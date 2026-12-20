import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Layers } from "lucide-react";
import { adminCopy } from "@/content/admin";
import { getShadowPassagesPage } from "@/features/admin/data";
import { AdminPage } from "@/features/admin/components/admin-page";
import { ButtonLink } from "@/features/admin/components/button-link";
import { ShadowPassagesEditor } from "@/features/admin/components/shadow-passages-editor";
import { StateNotice } from "@/features/admin/components/state-notice";

const copy = adminCopy.shadowPassages;
export const metadata = { title: copy.metadataTitle };

async function ShadowPassagesContent({
  params,
  searchParams,
}: PageProps<"/admin/lessons/[slug]/shadow-passages">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const result = await getShadowPassagesPage(slug, query.source === "db" ? "db" : null);
  if (result.kind === "not-found") notFound();

  const title = result.kind === "ok" ? result.title : slug;
  const lessonHref =
    result.kind === "ok" && result.source === "db"
      ? `/admin/lessons/system/${slug}`
      : `/admin/lessons/${slug}`;

  return (
    <AdminPage
      title={copy.heading}
      breadcrumb={[
        { label: adminCopy.admin, href: "/admin/dashboard" },
        { label: adminCopy.lessons, href: "/admin/lessons" },
        { label: title, href: lessonHref },
        { label: copy.breadcrumb },
      ]}
    >
      {result.kind === "error" ? (
        <StateNotice tone="error">{adminCopy.databaseError}</StateNotice>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-mist p-4 text-sm text-ink">
            <Layers className="size-5 shrink-0 text-azure" aria-hidden />
            <span className="rounded-full bg-white px-3 py-1 font-semibold">
              {result.source === "local" ? copy.sourceLocal : copy.sourceDb(result.version)}
            </span>
            {result.hasOther ? (
              <ButtonLink
                tone="mist"
                href={`/admin/lessons/${slug}/shadow-passages${result.source === "local" ? "?source=db" : ""}`}
              >
                {result.source === "local" ? copy.switchToDb : copy.switchToLocal}
              </ButtonLink>
            ) : null}
            <ButtonLink tone="outlineInk" href={lessonHref}>
              {copy.backToLesson}
            </ButtonLink>
          </div>

          {result.segments.length > 0 ? (
            <ShadowPassagesEditor
              key={`${slug}:${result.source}:${result.base}`}
              slug={slug}
              source={result.source}
              base={result.base}
              segments={result.segments}
              savedPassages={result.savedPassages}
              canSave={result.edit.canSave}
              disabledReason={result.edit.reason}
            />
          ) : (
            <StateNotice
              action={
                <ButtonLink tone="mist" href={lessonHref}>
                  {copy.backToLesson}
                </ButtonLink>
              }
            >
              {copy.noAudio}
            </StateNotice>
          )}
        </>
      )}
    </AdminPage>
  );
}

export default function ShadowPassagesPage(
  props: PageProps<"/admin/lessons/[slug]/shadow-passages">,
) {
  return (
    <Suspense fallback={null}>
      <ShadowPassagesContent {...props} />
    </Suspense>
  );
}
