"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { adminCopy, formatAdminDate } from "@/content/admin";
import {
  filterAndSortLearners,
  type AdminLearnerFilter,
  type AdminLearnerRow,
  type AdminLearnerSortKey,
} from "../learners-metrics";
import { StateNotice } from "./state-notice";

const copy = adminCopy.learnersPage;
const sortKeys: AdminLearnerSortKey[] = ["lastActiveAt", "joinedAt", "minutes7d", "lessonsDone", "email"];
const field = "min-h-11 min-w-0 rounded-2xl border border-ink/15 bg-white px-4";
const chip = "min-h-11 rounded-full px-4 text-sm font-semibold";

function fields(row: AdminLearnerRow) {
  return {
    email: (
      <>
        <span className="block wrap-anywhere font-semibold">{row.email}</span>
        {row.isAdmin && (
          <span className="inline-block rounded-full bg-azure/10 px-2 py-1 text-xs text-azure">{copy.admin}</span>
        )}
        {row.inactive3d && (
          <span className="inline-block rounded-full bg-warn/15 px-2 py-1 text-xs text-warn">
            {copy.inactive3d}
          </span>
        )}
      </>
    ),
    joinedAt: formatAdminDate(row.joinedAt).split(" ")[0],
    level: `${copy.listen} ${row.listenLevel ?? "—"} · ${copy.speak} ${row.speakLevel ?? "—"}`,
    lastActiveAt: row.lastActiveDate ? row.lastActiveDate.split("-").reverse().join("/") : copy.never,
    minutes7d: row.minutes7d,
    lessonsDone: row.lessonsDone,
  };
}

function ProgressLink({ id }: { id: string }) {
  return (
    <Link
      className="inline-flex min-h-11 w-full items-center justify-center font-semibold underline underline-offset-4"
      href={`/admin/learners/${id}`}
    >
      {copy.view}
    </Link>
  );
}

export function LearnersTableClient({
  initialLearners,
  deletedBanner,
}: {
  initialLearners: AdminLearnerRow[];
  deletedBanner?: boolean;
}) {
  const [filter, setFilter] = useState<AdminLearnerFilter>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<AdminLearnerSortKey>("lastActiveAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const rows = useMemo(
    () => filterAndSortLearners(initialLearners, { filter, query, sortBy, sortDir }),
    [initialLearners, filter, query, sortBy, sortDir],
  );
  const Direction = sortDir === "asc" ? ArrowUp : ArrowDown;
  const counts = {
    all: initialLearners.length,
    inactive3d: initialLearners.filter((row) => row.inactive3d).length,
  };
  const columns = Object.keys(copy.columns) as (keyof typeof copy.columns)[];
  return (
    <section className="grid min-w-0 gap-4 text-ink">
      {deletedBanner && <StateNotice>{copy.deleted}</StateNotice>}
      {!counts.all ? (
        <StateNotice>{copy.empty}</StateNotice>
      ) : (
        <>
          <div role="group" aria-label={copy.filter} className="flex flex-wrap gap-2">
            {(["all", "inactive3d"] as const).map((key) => (
              <button
                key={key}
                aria-pressed={filter === key}
                className={`${chip} ${filter === key ? "bg-ink text-white" : "bg-mist text-ink"}`}
                onClick={() => setFilter(key)}
              >
                {copy[key]} ({counts[key]})
              </button>
            ))}
          </div>
          <div className="grid gap-3 md:flex">
            <label className="sr-only" htmlFor="email">
              {copy.search}
            </label>
            <input
              id="email"
              type="search"
              className={field + " flex-1"}
              value={query}
              placeholder={copy.search + "…"}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="sort">
                {copy.sort}
              </label>
              <select
                id="sort"
                className={field + " flex-1"}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as AdminLearnerSortKey)}
              >
                {sortKeys.map((key) => (
                  <option key={key} value={key}>
                    {copy.columns[key]}
                  </option>
                ))}
              </select>
              <button
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-mist"
                aria-label={copy.sort + " · " + copy[sortDir]}
                onClick={() => setSortDir(sortDir === "asc" ? "desc" : "asc")}
              >
                <Direction aria-hidden className="size-5" />
              </button>
            </div>
          </div>
          {!rows.length ? (
            <StateNotice
              action={
                <button
                  className={chip + " bg-mist"}
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  {copy.clear}
                </button>
              }
            >
              {copy.noMatches}
            </StateNotice>
          ) : (
            <>
              <ul className="grid gap-3 text-sm tabular-nums md:hidden">
                {rows.map((row) => {
                  const values = fields(row);
                  return (
                    <li key={row.id} className="rounded-2xl bg-mist p-4">
                      {values.email}
                      <dl className="my-2 grid gap-1">
                        {columns.slice(1).map((key) => (
                          <div key={key} className="flex justify-between gap-2">
                            <dt className="text-ink-soft">{copy.columns[key]}</dt>
                            <dd>{values[key]}</dd>
                          </div>
                        ))}
                      </dl>
                      <ProgressLink id={row.id} />
                    </li>
                  );
                })}
              </ul>
              <div className="hidden overflow-hidden rounded-2xl border border-ink/10 bg-white md:block">
                <table className="w-full table-fixed text-left text-sm tabular-nums">
                  <thead className="bg-mist text-ink-soft">
                    <tr>
                      {columns.map((key) => (
                        <th key={key} className={key === "email" ? "w-1/4 p-2" : "p-2"} scope="col">
                          {copy.columns[key]}
                        </th>
                      ))}
                      <th scope="col" className="p-2">
                        {copy.view}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const values = fields(row);
                      return (
                        <tr
                          key={row.id}
                          className="border-t border-ink/10 transition-colors duration-150 hover:bg-mist/50 motion-reduce:transition-none"
                        >
                          {columns.map((key) => (
                            <td key={key} className="wrap-anywhere p-2">
                              {values[key]}
                            </td>
                          ))}
                          <td className="p-2">
                            <ProgressLink id={row.id} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
