"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { placementCopy } from "@/content/placement";
import { PLACEMENT_BANDS, type PlacementBand } from "@/features/placement/config";
import type { AdminPlacementItem } from "@/features/placement/data";
import { deletePlacementItemAction } from "@/app/admin/placement/actions";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/features/admin/components/button-link";
import { StateNotice } from "@/features/admin/components/state-notice";

const copy = placementCopy.admin;

export function PlacementOverview({
  initialItems,
}: {
  initialItems: readonly AdminPlacementItem[];
}) {
  const [items, setItems] = useState<AdminPlacementItem[]>([...initialItems]);
  const [removingBand, setRemovingBand] = useState<PlacementBand | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const byBand = new Map<PlacementBand, AdminPlacementItem>();
  for (const item of items) {
    byBand.set(item.band, item);
  }

  const missingBands = PLACEMENT_BANDS.filter((band) => !byBand.has(band));
  const assignedCount = PLACEMENT_BANDS.length - missingBands.length;

  function handleDelete(band: PlacementBand) {
    setNotice(null);
    setRemovingBand(band);
    startTransition(async () => {
      const res = await deletePlacementItemAction({ band });
      setRemovingBand(null);
      if (!res.ok) {
        setNotice({ tone: "error", text: res.error });
        return;
      }
      setItems((prev) => prev.filter((item) => item.band !== band));
      setNotice({ tone: "ok", text: copy.removedMarkerNotice });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-3xl bg-mist p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-ink">
            {copy.summaryCount(assignedCount, PLACEMENT_BANDS.length)}
          </h2>
          <ButtonLink tone="blue" href="/admin/lessons?group=system">
            {copy.pickLessonCta}
          </ButtonLink>
        </div>

        {missingBands.length > 0 ? (
          <StateNotice
            tone="error"
            action={
              <ButtonLink tone="blue" href="/admin/lessons?group=system">
                {copy.pickLessonCta}
              </ButtonLink>
            }
          >
            <p className="font-semibold text-ink">{copy.missingTitle}</p>
            <p className="mt-1 text-sm text-ink-soft">{copy.missingBody(missingBands)}</p>
          </StateNotice>
        ) : (
          <StateNotice tone="info">{copy.completeNotice}</StateNotice>
        )}

        {notice ? (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={`text-sm font-medium ${notice.tone === "error" ? "text-bad" : "text-good"}`}
          >
            {notice.text}
          </p>
        ) : null}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {PLACEMENT_BANDS.map((band) => {
          const item = byBand.get(band);
          const isRemoving = isPending && removingBand === band;

          return (
            <article
              key={band}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-ink/10 bg-white p-5"
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-lg font-bold text-ink">{band}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {item ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-3 py-1 text-xs font-semibold text-good">
                          <CheckCircle2 className="size-3.5" aria-hidden />
                          {copy.assignedBadge}
                        </span>
                        {item.lessonStatus !== "published" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-3 py-1 text-xs font-semibold text-warn">
                            <AlertCircle className="size-3.5" aria-hidden />
                            {copy.unpublishedBadge}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-warn/15 px-3 py-1 text-xs font-semibold text-warn">
                        <AlertCircle className="size-3.5" aria-hidden />
                        {copy.missingBadge}
                      </span>
                    )}
                  </div>
                </div>

                {item ? (
                  <div className="flex flex-col gap-2">
                    <Link
                      href={`/admin/lessons/system/${item.lessonSlug}`}
                      className="text-base font-semibold text-azure hover:underline"
                    >
                      {item.lessonTitle}
                    </Link>
                    <p className="text-xs font-semibold text-ink-soft">
                      {item.segmentId} · {copy.optionsCount(item.options.length)}
                    </p>
                    {item.segmentText ? (
                      <p lang="en" className="rounded-xl bg-mist/60 p-3 text-sm leading-relaxed text-ink">
                        “{item.segmentText}”
                      </p>
                    ) : null}
                    <p className="text-sm text-ink">{item.question}</p>
                  </div>
                ) : (
                  <p className="text-sm text-ink-soft">{copy.missingCardBody}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {item ? (
                  <>
                    <ButtonLink
                      tone="mist"
                      href={`/admin/lessons/system/${item.lessonSlug}`}
                    >
                      {item.lessonTitle}
                    </ButtonLink>
                    <Button
                      tone="outlineInk"
                      onClick={() => handleDelete(band)}
                      disabled={isPending}
                      className="min-h-11 px-5 text-sm"
                    >
                      {isRemoving ? copy.removingButton : copy.removeButton}
                    </Button>
                  </>
                ) : (
                  <Link
                    href="/admin/lessons?group=system"
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-azure hover:underline"
                  >
                    {copy.openLessonsLink}
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
