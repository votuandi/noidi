"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCopy, formatAdminDate } from "@/content/admin";
import type { ConsentStatus } from "../consent";
import { inputClass } from "./brief-form";
import { StateNotice } from "./state-notice";

const copy = adminCopy.realAudio;

export function ConsentUploadCard({
  slug,
  consent,
  enabled,
}: {
  slug: string;
  consent: ConsentStatus | null;
  enabled: boolean;
}) {
  const router = useRouter();
  const [speakerName, setSpeakerName] = useState(consent?.record?.speakerName ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [showForm, setShowForm] = useState(!consent?.ok);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!file) {
      setError("Vui lòng chọn file đồng ý.");
      return;
    }
    const formData = new FormData();
    formData.set("speakerName", speakerName.trim());
    formData.set("consent", file);

    setPending(true);
    try {
      const res = await fetch(`/api/admin/lessons/${slug}/consent`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "Không lưu được file đồng ý.");
        return;
      }
      setSaved(true);
      setFile(null);
      setShowForm(false);
      router.refresh();
    } catch {
      setError("Lỗi kết nối khi tải file đồng ý.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div id="consent" className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-mist/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {consent?.ok ? (
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
          ) : (
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
          )}
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold text-ink">{copy.consentCardTitle}</p>
            {consent?.ok ? (
              <p className="text-sm text-ink-soft">
                {copy.consentValidSummary(consent.record.fileName, consent.record.speakerName)}
                {" · "}
                {formatAdminDate(consent.record.uploadedAt)}
              </p>
            ) : (
              <p className="text-sm text-bad">{consent?.error ?? copy.consentMissing}</p>
            )}
          </div>
        </div>
        {enabled && consent?.ok && !showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex min-h-11 items-center rounded-full border border-ink/20 bg-white px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-azure/10"
          >
            {copy.consentReplaceButton}
          </button>
        ) : null}
      </div>

      {saved ? <StateNotice>{copy.consentSaved}</StateNotice> : null}

      {enabled && showForm ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 border-t border-ink/10 pt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="consent-speaker" className="text-sm font-semibold text-ink">
                {copy.speakerNameLabel}*
              </label>
              <input
                id="consent-speaker"
                className={`${inputClass} mt-1.5`}
                maxLength={80}
                required
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="consent-file" className="text-sm font-semibold text-ink">
                {copy.consentLabel}*
              </label>
              <input
                id="consent-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
          {error ? <StateNotice tone="error">{error}</StateNotice> : null}
          <div className="flex flex-wrap gap-3">
            <Button tone="blue" type="submit" disabled={pending}>
              {pending ? copy.consentUploading : copy.consentUploadButton}
            </Button>
            {consent?.ok ? (
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-4 text-sm font-semibold text-ink"
              >
                {copy.cancel}
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
