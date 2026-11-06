import type { ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";

export function StateNotice({ tone = "info", children, action }: { tone?: "info" | "error"; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === "error" ? TriangleAlert : Info;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-2xl border bg-white p-5 ${tone === "error" ? "border-bad/30" : "border-ink/10"}`}>
      <Icon aria-hidden className={`size-5 shrink-0 ${tone === "error" ? "text-bad" : "text-ink-soft"}`} />
      <div className="min-w-0 text-base text-ink">
        <div>{children}</div>
        {action ? <div className="mt-4">{action}</div> : null}
      </div>
    </div>
  );
}
