import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { adminCopy } from "@/content/admin";
import { getProductionLesson } from "../data";
import { AdminPage } from "./admin-page";
import { AudioBadge, CaptionsBadge, ScriptBadge } from "./script-badge";
import { LessonSteps } from "./lesson-steps";
import { StateNotice } from "./state-notice";

export function LessonSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="font-display text-2xl font-bold text-ink">{title}</h2><div className="mt-4">{children}</div></section>;
}
export async function LessonHeader({ slug, current, children }: { slug: string; current: "brief" | "script" | "audio" | "captions" | "tests" | "publish"; children: ReactNode }) {
  const result = await getProductionLesson(slug);
  if (result.kind === "not-found") notFound();
  const title = result.kind === "ok" ? result.data.title ?? slug : slug;
  return <AdminPage title={title} breadcrumb={[{ label: adminCopy.admin, href: "/admin/dashboard" }, { label: adminCopy.lessons, href: "/admin/lessons" }, { label: title }]}>
    {result.kind === "unavailable" ? <StateNotice>{adminCopy.localOnly}</StateNotice> : <>
      <div className="-mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft"><span className="break-all">{slug}</span><span aria-hidden>{adminCopy.separator}</span><span>{result.data.cefr || adminCopy.missing}</span><span aria-hidden>{adminCopy.separator}</span><ScriptBadge state={result.data.script} />{current === "audio" ? <AudioBadge state={result.data.audio} /> : null}{current === "captions" ? <CaptionsBadge state={result.data.captions} /> : null}</div>
      <LessonSteps captionsState={result.data.captions} slug={slug} current={current} scriptState={result.data.script} audioState={result.data.audio} />
      {children}
    </>}
  </AdminPage>;
}
