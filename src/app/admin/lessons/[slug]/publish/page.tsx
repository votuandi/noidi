import { Suspense } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { adminCopy } from "@/content/admin";
import { getPublishTab } from "@/features/admin/data";
import { LessonHeader, LessonSection } from "@/features/admin/components/lesson-header";
import { StateNotice } from "@/features/admin/components/state-notice";
import { ButtonLink } from "@/features/admin/components/button-link";
import { PublishPanel } from "@/features/admin/components/publish-panel";

export const metadata = { title: adminCopy.lessonMetadataTitle };
const copy = adminCopy.publishTab;
function Check({ ok, label, action, details }: { ok: boolean; label: string; action?: React.ReactNode; details?: string[] }) {
  const Icon = ok ? CircleCheck : CircleAlert;
  return <li><div className="flex min-h-11 flex-wrap items-center gap-2"><Icon aria-hidden className={`size-5 shrink-0 ${ok ? "text-good" : "text-bad"}`} /><span className="text-base text-ink">{label}</span>{!ok ? action : null}</div>
    {!ok && details?.length ? <ul className="ml-7 flex flex-col gap-1">{details.slice(0, 10).map((d, i) => <li key={i} className="text-sm text-bad">{d}</li>)}</ul> : null}</li>;
}
async function PublishTab({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getPublishTab(slug);
  const lesson = data.lesson.kind === "ok" ? data.lesson.data : null;
  if (!lesson) return <LessonHeader slug={slug} current="publish">{null}</LessonHeader>;
  const captions = lesson.captions === "approved", pack = data.pack, packOk = !!pack?.ok;
  const messages = pack?.issues.map((i) => i.message) ?? [];
  const testsOk = captions && pack !== null && (packOk || !messages.some((m) => /bài test/i.test(m)));
  const row = data.system;
  const status = row ? adminCopy.statuses[row.status as keyof typeof adminCopy.statuses] ?? row.status : "";
  const pending = row && row.status === "published" && row.published_version !== null && row.version > row.published_version;
  return <LessonHeader slug={slug} current="publish">
    <LessonSection title={copy.checks}>
      <div className="flex flex-col gap-6">
        <ul className="flex flex-col">
          <Check ok={captions} label={copy.captionsApproved} action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/captions`}>{copy.openCaptions}</ButtonLink>} />
          <Check ok={testsOk && !!pack} label={copy.testsPass} action={<ButtonLink tone="mist" href={`/admin/lessons/${slug}/tests`}>{copy.openTests}</ButtonLink>} />
          {data.isRecorded ? (
            <Check
              ok={data.consentOk}
              label={adminCopy.realAudio.publishConsentLabel}
              action={
                <ButtonLink tone="mist" href={`/admin/lessons/${slug}/audio#consent`}>
                  {adminCopy.realAudio.publishAddConsent}
                </ButtonLink>
              }
              details={data.consentError ? [data.consentError] : []}
            />
          ) : null}
          <Check ok={packOk} label={copy.packageValid} details={testsOk ? messages : []} />
        </ul>
        {data.dbError ? <StateNotice tone="error">{copy.dbError}</StateNotice> : <div className="flex flex-col gap-1 text-base text-ink">
          <p>{row ? copy.onSystem(row.version, status) : copy.none}</p>
          {pending && row.published_version !== null ? <p className="text-sm text-ink-soft">{copy.learnersUse(row.published_version)}</p> : null}
          {row?.status === "published" ? <p className="text-sm text-ink-soft">{copy.publishedNote}</p> : null}
        </div>}
        <PublishPanel slug={slug} enabled={data.enabled} disabled={!captions || !packOk || !data.consentOk} />
      </div>
    </LessonSection>
  </LessonHeader>;
}
export default function PublishPage({ params }: PageProps<"/admin/lessons/[slug]/publish">) {
  return <Suspense fallback={null}><PublishTab params={params} /></Suspense>;
}
