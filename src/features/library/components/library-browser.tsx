"use client";

import { useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accentLabel, libraryCopy, topicLabel } from "@/content/library";
import type { LibraryLesson } from "../data";
import { EMPTY_FILTERS, filterLessons, filterOptions, hasFilters, parseFilters, readStoredFilters, serializeFilters, writeStoredFilters, type LibraryFilters } from "../filters";
import { FilterGroup } from "./filter-group";
import { LessonCard } from "./lesson-card";

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
export function LibraryBrowser({ lessons }: { lessons: LibraryLesson[] }) {
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(new URLSearchParams(params.toString())), [params]);
  useEffect(() => {
    const current = parseFilters(new URLSearchParams(window.location.search));
    if (!hasFilters(current)) {
      const stored = readStoredFilters(storage());
      if (stored) window.history.replaceState(null, "", "?" + serializeFilters(stored));
    }
  }, []);
  const filtered = useMemo(() => filterLessons(lessons, filters), [lessons, filters]);
  const options = useMemo(() => filterOptions(lessons, filters), [lessons, filters]);
  function change(next: LibraryFilters) {
    const query = serializeFilters(next);
    window.history.replaceState(null, "", query ? "?" + query : window.location.pathname);
    writeStoredFilters(storage(), next);
  }
  return <>
    <section aria-label={libraryCopy.filtersLabel} className="mt-8 flex flex-col gap-4">
      <FilterGroup id="filter-topic" label={libraryCopy.groups.topic} options={options.topics.map(value => ({ value, label: topicLabel(value) }))} value={filters.topic} onChange={topic => change({ ...filters, topic })} />
      <FilterGroup id="filter-cefr" label={libraryCopy.groups.cefr} options={options.cefrs.map(value => ({ value, label: value }))} value={filters.cefr} onChange={cefr => change({ ...filters, cefr: cefr as LibraryFilters["cefr"] })} />
      <FilterGroup id="filter-accent" label={libraryCopy.groups.accent} options={options.accents.map(value => ({ value, label: accentLabel(value) }))} value={filters.accent} onChange={accent => change({ ...filters, accent })} />
      <FilterGroup id="filter-duration" label={libraryCopy.groups.duration} options={options.durations.map(value => ({ value, label: libraryCopy.durations[value] }))} value={filters.duration} onChange={duration => change({ ...filters, duration: duration as LibraryFilters["duration"] })} />
    </section>
    <div className="mt-6 flex min-h-11 items-center justify-between">
      <p aria-live="polite" className="text-sm text-ink-soft">{libraryCopy.count(filtered.length)}</p>
      {hasFilters(filters) ? <button type="button" onClick={() => change(EMPTY_FILTERS)} className="min-h-11 px-2 text-sm font-semibold text-azure underline-offset-4 hover:text-azure-deep hover:underline">{libraryCopy.clear}</button> : null}
    </div>
    {filtered.length ? <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map(lesson => <LessonCard key={lesson.id} lesson={lesson} />)}</ul> :
      <div className="mt-4 flex flex-col items-start gap-4 rounded-3xl bg-mist p-6 sm:p-8">
        <SearchX className="size-10 text-azure" aria-hidden />
        <h2 className="font-display text-2xl font-bold text-ink">{libraryCopy.noMatchTitle}</h2>
        <p className="text-base text-ink-soft">{libraryCopy.noMatchBody}</p>
        <Button tone="blue" onClick={() => change(EMPTY_FILTERS)}>{libraryCopy.clear}</Button>
      </div>}
  </>;
}
