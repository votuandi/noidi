"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { inputClass } from "./brief-form";
import { StateNotice } from "./state-notice";

const copy = adminCopy.realAudio;
const briefCopy = adminCopy.briefForm;

export function RealAudioImportForm({
  focusOptions,
  approvedScripts,
  asrFakeEnabled,
}: {
  focusOptions: { id: string; description: string }[];
  approvedScripts: { slug: string; title: string; cefr: string }[];
  asrFakeEnabled: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"free" | "script">("free");
  const [existingSlug, setExistingSlug] = useState(approvedScripts[0]?.slug ?? "");
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("workplace");
  const [situation, setSituation] = useState("");
  const [cefr, setCefr] = useState<"A2" | "B1" | "B2">("B1");
  const [accent, setAccent] = useState("en-US");
  const [focus, setFocus] = useState<string[]>(() => (focusOptions[0] ? [focusOptions[0].id] : []));
  const [speakerName, setSpeakerName] = useState("");
  const [provider, setProvider] = useState<"whisperx" | "fake">("whisperx");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [consentFile, setConsentFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleFocus(id: string, checked: boolean) {
    setFocus((old) => (checked ? [...old, id] : old.filter((item) => item !== id)));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!audioFile && !videoFile) {
      setError("Vui lòng chọn ít nhất file audio WAV hoặc file video.");
      return;
    }
    if (!consentFile) {
      setError("Vui lòng chọn file đồng ý của người nói.");
      return;
    }
    const formData = new FormData();
    formData.set("mode", mode);
    formData.set("speakerName", speakerName.trim());
    formData.set("provider", provider);
    if (audioFile) formData.set("audio", audioFile);
    if (videoFile) formData.set("video", videoFile);
    formData.set("consent", consentFile);
    if (mode === "script") {
      formData.set("existingSlug", existingSlug);
    } else {
      formData.set("slug", slug.trim());
      formData.set("title", title.trim());
      formData.set("topic", topic.trim());
      formData.set("situation", situation.trim());
      formData.set("cefr", cefr);
      formData.set("accent", accent);
      for (const item of focus) {
        formData.append("focus", item);
      }
    }

    setPending(true);
    try {
      const response = await fetch("/api/admin/lessons/import", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; slug?: string; error?: string }
        | null;
      if (!response.ok || !data?.ok || !data.slug) {
        setError(data?.error ?? "Không thể tải lên và căn thời gian. Thử lại sau.");
        return;
      }
      router.push(`/admin/lessons/${data.slug}/audio`);
    } catch {
      setError("Lỗi kết nối khi tải lên file. Kiểm tra lại rồi thử lại.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-ink">{copy.sourceLabel}</legend>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex min-h-11 items-center gap-2 text-base text-ink">
            <input
              type="radio"
              name="recorded-mode"
              value="free"
              checked={mode === "free"}
              onChange={() => setMode("free")}
            />
            {copy.modeFree}
          </label>
          <label
            className={`inline-flex min-h-11 items-center gap-2 text-base ${
              approvedScripts.length === 0 ? "text-ink-soft opacity-60" : "text-ink"
            }`}
          >
            <input
              type="radio"
              name="recorded-mode"
              value="script"
              checked={mode === "script"}
              disabled={approvedScripts.length === 0}
              onChange={() => setMode("script")}
            />
            {copy.modeScript}
          </label>
        </div>
        {approvedScripts.length === 0 ? (
          <p className="text-sm text-ink-soft">{copy.noApprovedScripts}</p>
        ) : null}
      </fieldset>

      {mode === "script" ? (
        <div>
          <label htmlFor="recorded-existing-slug" className="text-sm font-semibold text-ink">
            {copy.selectScript}*
          </label>
          <select
            id="recorded-existing-slug"
            className={`${inputClass} mt-1.5`}
            value={existingSlug}
            onChange={(e) => setExistingSlug(e.target.value)}
            required
          >
            {approvedScripts.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.title} ({item.cefr} · {item.slug})
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="recorded-slug" className="text-sm font-semibold text-ink">
              {briefCopy.slug}*
            </label>
            <input
              id="recorded-slug"
              className={`${inputClass} mt-1.5`}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              maxLength={80}
              required
              placeholder="vi-du-daily-standup"
            />
          </div>
          <div>
            <label htmlFor="recorded-title" className="text-sm font-semibold text-ink">
              {briefCopy.title}*
            </label>
            <input
              id="recorded-title"
              className={`${inputClass} mt-1.5`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
            />
          </div>
          <div>
            <label htmlFor="recorded-topic" className="text-sm font-semibold text-ink">
              {briefCopy.topic}*
            </label>
            <input
              id="recorded-topic"
              className={`${inputClass} mt-1.5`}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div>
            <label htmlFor="recorded-situation" className="text-sm font-semibold text-ink">
              {briefCopy.situation}*
            </label>
            <textarea
              id="recorded-situation"
              className={`${inputClass} mt-1.5 py-3`}
              rows={3}
              minLength={10}
              maxLength={1000}
              value={situation}
              onChange={(e) => setSituation(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="recorded-cefr" className="text-sm font-semibold text-ink">
                {briefCopy.cefr}*
              </label>
              <select
                id="recorded-cefr"
                className={`${inputClass} mt-1.5`}
                value={cefr}
                onChange={(e) => setCefr(e.target.value as "A2" | "B1" | "B2")}
              >
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="B2">B2</option>
              </select>
            </div>
            <div>
              <label htmlFor="recorded-accent" className="text-sm font-semibold text-ink">
                {briefCopy.accent}*
              </label>
              <select
                id="recorded-accent"
                className={`${inputClass} mt-1.5`}
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
              >
                {Object.entries(briefCopy.accents).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold text-ink">{briefCopy.focus}*</legend>
            <div className="mt-1 flex flex-col">
              {focusOptions.map((item) => (
                <label key={item.id} className="flex min-h-11 items-start gap-3 py-2">
                  <input
                    type="checkbox"
                    className="mt-1.5"
                    checked={focus.includes(item.id)}
                    onChange={(e) => toggleFocus(item.id, e.target.checked)}
                  />
                  <span>
                    <span lang="en">{item.id}</span>
                    {" — "}
                    <span lang="en" className="text-sm text-ink-soft">
                      {item.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-2xl bg-mist p-5">
        <div>
          <label htmlFor="recorded-wav" className="text-sm font-semibold text-ink">
            {copy.wavLabel}
            {videoFile ? (
              <span className="ml-1 font-normal text-ink-soft">{copy.wavOptionalHint}</span>
            ) : (
              "*"
            )}
          </label>
          <input
            id="recorded-wav"
            type="file"
            accept=".wav,audio/wav"
            required={!videoFile}
            onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="recorded-video" className="text-sm font-semibold text-ink">
            {copy.videoLabel}
          </label>
          <input
            id="recorded-video"
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.mkv"
            onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink"
          />
          <p className="mt-1 text-xs text-ink-soft">{copy.videoHint}</p>
        </div>
        <div>
          <label htmlFor="recorded-consent" className="text-sm font-semibold text-ink">
            {copy.consentLabel}*
          </label>
          <input
            id="recorded-consent"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
            required
            onChange={(e) => setConsentFile(e.target.files?.[0] ?? null)}
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="recorded-speaker" className="text-sm font-semibold text-ink">
            {copy.speakerNameLabel}*
          </label>
          <input
            id="recorded-speaker"
            className={`${inputClass} mt-1.5`}
            maxLength={80}
            required
            value={speakerName}
            onChange={(e) => setSpeakerName(e.target.value)}
            placeholder="Ví dụ: Nguyễn Lan"
          />
        </div>
        <div>
          <label htmlFor="recorded-provider" className="text-sm font-semibold text-ink">
            {copy.providerLabel}
          </label>
          <select
            id="recorded-provider"
            className={`${inputClass} mt-1.5`}
            value={provider}
            onChange={(e) => setProvider(e.target.value as "whisperx" | "fake")}
          >
            <option value="whisperx">{copy.providerWhisperX}</option>
            {asrFakeEnabled ? <option value="fake">{copy.providerFake}</option> : null}
          </select>
        </div>
      </div>

      {error ? <StateNotice tone="error">{error}</StateNotice> : null}

      <div className="flex flex-wrap items-center gap-4">
        <Button tone="blue" type="submit" disabled={pending}>
          {pending ? copy.submitting : copy.submit}
        </Button>
        <Link
          href="/admin/lessons"
          className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink"
        >
          {copy.cancel}
        </Link>
      </div>
    </form>
  );
}
