"use client";
import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { adminCopy } from "../../../content/admin";
import type { sendAdminTestReminder } from "../../habits/dispatch";
type Report = Awaited<ReturnType<typeof sendAdminTestReminder>>;
const c = adminCopy.reminders;

export function TestReminderCard({
  totalSent,
  pushSent,
  emailSent,
  email,
}: {
  totalSent: number;
  pushSent: number;
  emailSent: number;
  email: string;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Report | "error" | null>(null);
  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/admin/reminders/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error();
      setResult(await response.json());
    } catch {
      setResult("error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <article className="rounded-2xl bg-mist p-5">
        <h3 className="text-sm text-ink-soft">{c.count}</h3>
        <p className="mt-1 font-display text-4xl font-extrabold tabular-nums text-ink">
          {totalSent}
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          {c.breakdown(pushSent, emailSent)}
        </p>
      </article>
      <article className="flex flex-col justify-between gap-4 rounded-2xl bg-mist p-5">
        <div>
          <h3 className="font-semibold text-ink">{c.test}</h3>
          <p className="mt-2 text-sm break-words text-ink-soft">
            {c.description(email)}
          </p>
        </div>
        <Button
          tone="blue"
          className="min-h-11 self-start"
          disabled={busy}
          onClick={send}
        >
          {busy ? c.sending : c.send}
        </Button>
        <div role="status" aria-live="polite" className="text-sm text-ink">
          {result === "error" ? (
            <p className="text-bad">{c.error}</p>
          ) : (
            result && (
              <>
                <p>
                  {c.push}: {c.labels[result.push.status]}{" "}
                  {result.push.attempted > 0 &&
                    `(${result.push.sent}/${result.push.attempted})`}
                </p>
                <p>
                  {c.email}: {c.labels[result.email.status]}
                </p>
                <p>
                  {c.lesson}: {result.lessonTitle ?? c.none}
                </p>
              </>
            )
          )}
        </div>
      </article>
    </div>
  );
}
