import { Archive, CircleCheck, PencilLine } from "lucide-react";
import { adminCopy } from "@/content/admin";
import type { LessonStatus } from "../review";

const icons = { draft: PencilLine, published: CircleCheck, archived: Archive };
const colors = { draft: "text-azure", published: "text-good", archived: "text-ink-soft" };

export function LessonStatusBadge({ status }: { status: LessonStatus }) {
  const Icon = icons[status];
  return <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-mist px-3 text-sm font-medium text-ink">
    <Icon aria-hidden className={`size-4 ${colors[status]}`} />{adminCopy.statuses[status]}
  </span>;
}
