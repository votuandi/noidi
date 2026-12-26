"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteLearnerAccountAction } from "@/app/admin/learners/[id]/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { normalizeEmailConfirm } from "../learners-metrics";

const copy = adminCopy.learnersPage;
const field = "mt-2 block min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-4";

export function DeleteLearnerCard({
  userId,
  email,
  isAdmin,
  isSelf,
}: {
  userId: string;
  email: string;
  isAdmin: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const disabled =
    pending || !confirmEmail.trim() || normalizeEmailConfirm(confirmEmail) !== normalizeEmailConfirm(email);

  async function submit() {
    if (disabled) return;
    setPending(true);
    setError("");
    try {
      const result = await deleteLearnerAccountAction({ userId, confirmEmail, reason });
      if (result.ok) {
        router.push("/admin/learners?deleted=1");
        router.refresh();
        return;
      }
      setError(result.message);
    } catch {
      setError(copy.failed);
    }
    setPending(false);
  }

  function cancel() {
    setOpen(false);
    setConfirmEmail("");
    setReason("");
    setError("");
  }

  return (
    <section className="space-y-4 rounded-2xl border border-bad/25 bg-white p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold text-ink">{copy.remove}</h2>
      {isAdmin || isSelf ? (
        <p className="text-sm text-ink-soft">{copy.protected}</p>
      ) : !open ? (
        <Button tone="outlineInk" onClick={() => setOpen(true)}>
          <Trash2 className="size-5" aria-hidden />
          {copy.remove}
        </Button>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="font-semibold text-bad">{copy.warning}</p>
          <label className="wrap-anywhere">
            {copy.confirmLabel(email)}
            <input
              className={field}
              type="text"
              inputMode="email"
              autoComplete="off"
              disabled={pending}
              required
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
            />
          </label>
          <label>
            {copy.optionalReason}
            <input
              className={field}
              maxLength={200}
              disabled={pending}
              placeholder={copy.placeholder}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm font-medium text-bad">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button tone="ink" type="submit" disabled={disabled}>
              {copy.confirm}
            </Button>
            <Button tone="mist" disabled={pending} onClick={cancel}>
              {copy.cancel}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
