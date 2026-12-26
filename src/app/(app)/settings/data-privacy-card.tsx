"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Download, TriangleAlert } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { buttonBase, buttonTones } from "../../../components/ui/button-tones";
import { privacyCopy } from "../../../content/privacy";
import { postPrivacy, saveRetentionDays } from "../../../features/privacy/client";
import { RetentionOptions } from "../../../features/privacy/retention-options";
import { isDeleteAccountConfirmValid, type RetentionDays } from "../../../lib/privacy/retention";

const copy = privacyCopy.settings;
type Action = "retention" | "recordings" | "account";
type Feedback = { action: Action; ok: boolean; text: string };

function FeedbackLine({ feedback, action }: { feedback: Feedback | null; action: Action }) {
  if (feedback?.action !== action) return null;
  const Icon = feedback.ok ? CircleCheck : TriangleAlert;
  return (
    <p role={feedback.ok ? "status" : "alert"} className={`flex items-center gap-2 text-sm font-medium ${feedback.ok ? "text-good" : "text-bad"}`}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {feedback.text}
    </p>
  );
}

export function DataPrivacyCard({ initialRetentionDays, initialRecordingCount }: {
  initialRetentionDays: RetentionDays;
  initialRecordingCount: number;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [days, setDays] = useState(initialRetentionDays);
  const [syncedDays, setSyncedDays] = useState(initialRetentionDays);
  const [confirming, setConfirming] = useState<"recordings" | "account" | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [pending, setPending] = useState<Action | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const busy = pending !== null || refreshing;

  // Thời hạn có thể vừa đổi ở hộp chọn trong bài học: giá trị mới từ server thay cho lựa chọn cũ trên thẻ.
  if (syncedDays !== initialRetentionDays) {
    setSyncedDays(initialRetentionDays);
    setDays(initialRetentionDays);
  }

  const refresh = () => startRefresh(() => router.refresh());

  // Next giữ state khi rời trang (<Activity>): quay lại thì lấy số liệu mới, vì nút Back có thể dùng bản đã lưu.
  const shownBefore = useRef(false);
  useEffect(() => {
    if (shownBefore.current) startRefresh(() => router.refresh());
    shownBefore.current = true;
  }, [router]);

  // Rời trang thì đóng mọi bước xác nhận đang mở.
  useLayoutEffect(() => () => {
    setConfirming(null);
    setConfirmText("");
    setFeedback(null);
  }, []);

  const run = async (action: Action, request: () => Promise<boolean>, okText: string, errorText: string) => {
    setPending(action);
    setFeedback(null);
    const ok = await request();
    setPending(null);
    setFeedback({ action, ok, text: ok ? okText : errorText });
    return ok;
  };

  const saveRetention = async () => {
    if (await run("retention", () => saveRetentionDays(days), copy.saved, copy.saveError)) refresh();
  };

  const deleteRecordings = async () => {
    if (await run("recordings", () => postPrivacy("/api/account/recordings/delete"), copy.deletedAll, copy.deleteAllError)) {
      setConfirming(null);
      refresh();
    }
  };

  const deleteAccount = async () => {
    setPending("account");
    setFeedback(null);
    if (await postPrivacy("/api/account/delete", { confirm: confirmText })) {
      window.location.assign("/login?deleted=1");
      return;
    }
    setPending(null);
    setFeedback({ action: "account", ok: false, text: copy.deleteAccountError });
  };

  return (
    <section aria-labelledby="data-privacy-heading" className="mt-6 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
      <h2 id="data-privacy-heading" className="font-display text-2xl font-bold text-ink">{copy.heading}</h2>

      <div className="flex flex-col gap-4">
        <RetentionOptions name="recording-retention" value={days} onChange={setDays} disabled={busy} />
        <p className="text-sm leading-relaxed text-ink-soft">{copy.retentionHint}</p>
        <div>
          <Button tone="blue" disabled={busy} onClick={() => void saveRetention()} className="w-full sm:w-auto">
            {pending === "retention" ? copy.saving : copy.save}
          </Button>
        </div>
        <FeedbackLine feedback={feedback} action="retention" />
      </div>

      <div className="flex flex-col gap-3 border-t border-ink/10 pt-6">
        <h3 className="text-base font-semibold text-ink">{copy.recordingsTitle}</h3>
        <p className="text-sm text-ink-soft tabular-nums">
          {initialRecordingCount > 0 ? copy.recordingsCount(initialRecordingCount) : copy.recordingsEmpty}
        </p>
        {confirming === "recordings" ? (
          <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5">
            <p className="text-base text-ink">{copy.deleteAllConfirm}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button tone="ink" disabled={busy} onClick={() => void deleteRecordings()}>
                {pending === "recordings" ? copy.deleting : copy.deleteAllYes}
              </Button>
              <Button tone="outlineInk" disabled={busy} onClick={() => setConfirming(null)}>{copy.cancel}</Button>
            </div>
          </div>
        ) : (
          <div>
            <Button tone="outlineInk" disabled={busy || initialRecordingCount === 0} onClick={() => setConfirming("recordings")} className="w-full sm:w-auto">
              {copy.deleteAll}
            </Button>
          </div>
        )}
        <FeedbackLine feedback={feedback} action="recordings" />
      </div>

      <div className="flex flex-col gap-3 border-t border-ink/10 pt-6">
        <h3 className="text-base font-semibold text-ink">{copy.exportTitle}</h3>
        <p className="text-sm leading-relaxed text-ink-soft">{copy.exportHint}</p>
        <div>
          <a href="/api/account/export" download className={`${buttonBase} ${buttonTones.outlineInk} w-full sm:w-auto`}>
            <Download className="size-5" aria-hidden />
            {copy.export}
          </a>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-bad/30 bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
          <TriangleAlert className="size-5 text-bad" aria-hidden />
          {copy.dangerTitle}
        </h3>
        <p className="text-sm leading-relaxed text-ink-soft">{copy.dangerHint}</p>
        {confirming === "account" ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && isDeleteAccountConfirmValid(confirmText)) void deleteAccount();
            }}
          >
            <label className="flex flex-col gap-2 text-sm font-semibold text-ink">
              {copy.confirmLabel}
              <input
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                disabled={busy}
                maxLength={60}
                autoComplete="off"
                autoFocus
                className="min-h-11 w-full rounded-2xl border border-ink/20 bg-white px-4 text-base font-normal text-ink"
              />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button type="submit" tone="ink" disabled={busy || !isDeleteAccountConfirmValid(confirmText)}>
                {pending === "account" ? copy.deleting : copy.confirmYes}
              </Button>
              <Button tone="outlineInk" disabled={busy} onClick={() => { setConfirming(null); setConfirmText(""); }}>{copy.cancel}</Button>
            </div>
          </form>
        ) : (
          <div>
            <Button tone="ink" disabled={busy} onClick={() => setConfirming("account")} className="w-full sm:w-auto">{copy.deleteAccount}</Button>
          </div>
        )}
        <FeedbackLine feedback={feedback} action="account" />
      </div>

      <Link href="/privacy" className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-azure hover:text-azure-deep">
        {privacyCopy.readPolicy}
      </Link>
    </section>
  );
}
