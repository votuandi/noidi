import Link from "next/link";
import { adminCopy } from "@/content/admin";
import type { LessonStatus } from "../review";

export function LessonGroupTabs({ group, status }: { group: "production" | "system"; status: LessonStatus | null }) {
  return <div>
    <nav aria-label={adminCopy.review.groupLabel} className="flex flex-wrap gap-2">
      {(["production", "system"] as const).map((value) => <Link key={value} href={value === "system" ? "/admin/lessons?group=system" : "/admin/lessons"}
        aria-current={group === value ? "page" : undefined}
        className={`inline-flex min-h-11 items-center rounded-full px-5 text-base font-semibold ${group === value ? "bg-ink text-white" : "bg-mist text-ink hover:bg-sun"}`}>{adminCopy[value]}</Link>)}
    </nav>
    {group === "system" ? <nav aria-label={adminCopy.review.filterLabel} className="mt-4 flex flex-wrap gap-2">
      {([null, "draft", "published", "archived"] as const).map((value) => <Link key={value ?? "all"}
        href={`/admin/lessons?group=system${value ? `&status=${value}` : ""}`} aria-current={status === value ? "page" : undefined}
        className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${status === value ? "border-azure bg-azure text-white" : "border-ink/20 text-ink hover:border-ink/40 hover:bg-mist"}`}>{value ? adminCopy.statuses[value] : adminCopy.review.all}</Link>)}
    </nav> : null}
  </div>;
}
