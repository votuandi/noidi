"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Mic,
  MinusCircle,
  PlusCircle,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonBase, buttonTones } from "@/components/ui/button-tones";
import { StateNotice } from "@/features/admin/components/state-notice";
import { createWavRecorder, type RecordedWav, type WavRecorder } from "@/features/scoring/recorder";
import { createClientScoringAdapter } from "@/lib/scoring/client";
import {
  ScoringError,
  type AssessmentResult,
  type SpeechQuota,
  type WordErrorType,
  type WordScore,
} from "@/lib/scoring/types";

export interface PlannedError {
  index: number | null;
  word: string | null;
  type: string;
  note: string;
}

export interface SpikeSentence {
  id: string;
  lesson: string;
  segment: string;
  text: string;
  planned_errors: PlannedError[];
}

type DevTab = "assess" | "spike";
type SpikeVariant = "correct" | "error";

const DEFAULT_SENTENCE = "Yesterday I fixed the login bug on the staging server.";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return reduced;
}

function wordStatusMeta(word: WordScore): {
  label: string;
  className: string;
  kind: "good" | "warn" | "bad";
  errorType: WordErrorType;
} {
  if (word.errorType === "omission") {
    return {
      label: "Thiếu",
      className: "bg-bad/10 text-bad border-bad/25",
      kind: "bad",
      errorType: "omission",
    };
  }
  if (word.errorType === "insertion") {
    return {
      label: "Thừa",
      className: "bg-warn/10 text-warn border-warn/25",
      kind: "warn",
      errorType: "insertion",
    };
  }
  if (word.errorType === "mispronunciation" || (word.score !== null && word.score < 60)) {
    return {
      label: "Sai",
      className: "bg-bad/10 text-bad border-bad/25",
      kind: "bad",
      errorType: "mispronunciation",
    };
  }
  if (word.score !== null && word.score < 80) {
    return {
      label: "Cần chỉnh",
      className: "bg-warn/10 text-warn border-warn/25",
      kind: "warn",
      errorType: "none",
    };
  }
  return {
    label: "Đúng",
    className: "bg-good/10 text-good border-good/25",
    kind: "good",
    errorType: "none",
  };
}

function WordStatusIcon({ errorType, kind }: { errorType: WordErrorType; kind: "good" | "warn" | "bad" }) {
  if (errorType === "omission") return <MinusCircle className="size-3.5 shrink-0" aria-hidden />;
  if (errorType === "insertion") return <PlusCircle className="size-3.5 shrink-0" aria-hidden />;
  if (kind === "good") return <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />;
  return <AlertCircle className="size-3.5 shrink-0" aria-hidden />;
}

function formatSeconds(sec: number): string {
  return Number.isInteger(sec) ? String(sec) : sec.toFixed(1);
}

export function ScoringDevClient({
  sentences,
  canSaveToSpike,
}: {
  sentences: SpikeSentence[];
  canSaveToSpike: boolean;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const adapter = useMemo(() => createClientScoringAdapter(), []);
  const recorderRef = useRef<WavRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activeTab, setActiveTab] = useState<DevTab>("assess");
  const [quota, setQuota] = useState<SpeechQuota | null>(null);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);

  // Tab 1: Thử chấm câu
  const [referenceText, setReferenceText] = useState<string>(
    sentences[0]?.text ?? DEFAULT_SENTENCE,
  );
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordedWav, setRecordedWav] = useState<RecordedWav | null>(null);

  const [isScoring, setIsScoring] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResult | null>(null);

  // Tab 2: 40 bản Spike
  const [selectedSentenceId, setSelectedSentenceId] = useState<string>(sentences[0]?.id ?? "s01");
  const [selectedVariant, setSelectedVariant] = useState<SpikeVariant>("correct");
  const [spikeRecordings, setSpikeRecordings] = useState<Record<string, RecordedWav>>({});
  const [savedSpikeKeys, setSavedSpikeKeys] = useState<Record<string, boolean>>({});
  const [savingSpike, setSavingSpike] = useState(false);
  const [spikeStatus, setSpikeStatus] = useState<{ tone: "info" | "error"; text: string } | null>(
    null,
  );

  // Tải hạn mức ban đầu
  useEffect(() => {
    let active = true;
    adapter
      .fetchQuota()
      .then((q) => {
        if (!active) return;
        setQuota(q);
        setQuotaNotice(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ScoringError) {
          if (err.quota) setQuota(err.quota);
          setQuotaNotice(err.message);
        }
      });
    return () => {
      active = false;
    };
  }, [adapter]);

  // Tạo và dọn URL object khi đổi bản ghi
  const audioUrl = useMemo(
    () => (recordedWav ? URL.createObjectURL(recordedWav.blob) : null),
    [recordedWav],
  );

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Dọn recorder & timer khi unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      recorderRef.current?.cancel();
    };
  }, []);

  const currentSpikeFileName = `${selectedSentenceId}-${selectedVariant}.wav`;
  const currentSpikeWav = spikeRecordings[currentSpikeFileName] ?? null;
  const currentSpikeAudioUrl = useMemo(
    () => (currentSpikeWav ? URL.createObjectURL(currentSpikeWav.blob) : null),
    [currentSpikeWav],
  );

  useEffect(() => {
    return () => {
      if (currentSpikeAudioUrl) URL.revokeObjectURL(currentSpikeAudioUrl);
    };
  }, [currentSpikeAudioUrl]);

  const recordedSpikeCount = Object.keys(spikeRecordings).length;
  const quotaExceeded = Boolean(quota?.exceeded);
  const quotaPercent =
    quota && quota.dailyLimitSeconds > 0
      ? Math.min(100, Math.round((quota.usedSeconds / quota.dailyLimitSeconds) * 100))
      : quota && quota.dailyLimitSeconds === 0
        ? 100
        : 0;

  async function startRecording() {
    setRecordError(null);
    setScoreError(null);
    setSpikeStatus(null);
    try {
      const rec = createWavRecorder();
      recorderRef.current = rec;
      await rec.start();
      setIsRecording(true);
      setElapsedSeconds(0);
      const started = Date.now();
      timerRef.current = setInterval(() => {
        setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
      }, 250);
    } catch (err) {
      setRecordError(
        err instanceof Error
          ? err.message
          : "Không thể truy cập micro. Hãy kiểm tra quyền micro của trình duyệt.",
      );
    }
  }

  async function stopRecording(target: "assess" | "spike") {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    recorderRef.current = null;
    setIsRecording(false);
    if (!rec) return;

    try {
      const wav = await rec.stop();
      if (wav.durationMs < 150) {
        setRecordError("Bản ghi quá ngắn. Hãy bấm Ghi âm và nói rõ câu.");
        return;
      }
      if (target === "assess") {
        setRecordedWav(wav);
        setResult(null);
        setScoreError(null);
      } else {
        setSpikeRecordings((prev) => ({
          ...prev,
          [currentSpikeFileName]: wav,
        }));
        setSavedSpikeKeys((prev) => ({
          ...prev,
          [currentSpikeFileName]: false,
        }));
      }
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : "Không thể hoàn tất bản ghi.");
    }
  }

  async function handleUploadWav(file: File | null, target: "assess" | "spike") {
    if (!file) return;
    setRecordError(null);
    const buf = await file.arrayBuffer();
    const wavBytes = new Uint8Array(buf);
    const dataBytes = Math.max(0, wavBytes.byteLength - 44);
    const durationMs = Math.round((dataBytes / 32_000) * 1000);
    const wav: RecordedWav = {
      wavBytes,
      blob: new Blob([wavBytes], { type: "audio/wav" }),
      durationMs,
    };
    if (target === "assess") {
      setRecordedWav(wav);
      setResult(null);
      setScoreError(null);
    } else {
      setSpikeRecordings((prev) => ({
        ...prev,
        [currentSpikeFileName]: wav,
      }));
    }
  }

  async function handleAssess() {
    if (!recordedWav || isScoring || quotaExceeded) return;
    const text = referenceText.trim();
    if (!text) {
      setScoreError("Vui lòng nhập câu tham chiếu trước khi chấm.");
      return;
    }

    setIsScoring(true);
    setScoreError(null);
    try {
      const res = await adapter.assess(recordedWav.wavBytes, text, "en-US");
      setResult(res);
      const latestQuota = adapter.getLastQuota();
      if (latestQuota) setQuota(latestQuota);
    } catch (err) {
      if (err instanceof ScoringError) {
        if (err.quota) setQuota(err.quota);
        setScoreError(err.message);
      } else {
        setScoreError("Có lỗi xảy ra khi chấm phát âm. Bản ghi vẫn được giữ — hãy bấm Chấm lại.");
      }
    } finally {
      setIsScoring(false);
    }
  }

  async function handleSaveSpikeToRepo() {
    if (!currentSpikeWav || savingSpike) return;
    setSavingSpike(true);
    setSpikeStatus(null);
    try {
      const form = new FormData();
      form.set("fileName", currentSpikeFileName);
      form.set("audio", currentSpikeWav.blob, currentSpikeFileName);
      const res = await fetch("/api/dev/spike-recording", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      const body = (await res.json().catch(() => null)) as
        | { saved?: boolean; path?: string; message?: string }
        | null;
      if (!res.ok) {
        setSpikeStatus({
          tone: "error",
          text: body?.message || `Không lưu được tệp (${res.status}).`,
        });
        return;
      }
      setSavedSpikeKeys((prev) => ({ ...prev, [currentSpikeFileName]: true }));
      setSpikeStatus({
        tone: "info",
        text: `Đã lưu ${body?.path ?? currentSpikeFileName}.`,
      });
    } catch {
      setSpikeStatus({ tone: "error", text: "Mất kết nối khi lưu tệp WAV." });
    } finally {
      setSavingSpike(false);
    }
  }

  function handleDownloadSpikeWav() {
    if (!currentSpikeWav) return;
    const url = URL.createObjectURL(currentSpikeWav.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = currentSpikeFileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const activeSentence =
    sentences.find((s) => s.id === selectedSentenceId) ?? sentences[0] ?? null;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 py-10 sm:px-8">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-extrabold text-ink">
            Thử chấm phát âm (Dev)
          </h1>
          <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink-soft">
            WAV 16 kHz mono · en-US
          </span>
        </div>

        {/* Thanh hạn mức hôm nay */}
        <div className="rounded-2xl bg-mist p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-ink">Hạn mức chấm phát âm hôm nay</span>
            <span className="tabular-nums text-ink-soft">
              {quota
                ? `${formatSeconds(quota.usedSeconds)} / ${quota.dailyLimitSeconds} s (còn ${formatSeconds(quota.remainingSeconds)} s)`
                : "Đang kiểm tra hạn mức…"}
            </span>
          </div>
          <div
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-ink/10"
            role="progressbar"
            aria-valuenow={quotaPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Hạn mức chấm phát âm đã dùng hôm nay"
          >
            <div
              className={`h-full rounded-full transition-all ${
                quotaExceeded ? "bg-bad" : quotaPercent >= 80 ? "bg-warn" : "bg-azure"
              }`}
              style={{ width: `${quotaPercent}%` }}
            />
          </div>
        </div>

        {quotaExceeded ? (
          <StateNotice tone="info">
            Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Hệ thống tạm dừng chấm điểm, nhưng bạn
            vẫn có thể ghi âm và nghe lại bình thường.
          </StateNotice>
        ) : quotaNotice ? (
          <StateNotice tone="info">{quotaNotice}</StateNotice>
        ) : null}
      </header>

      {/* Tab switcher */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Chế độ thử chấm phát âm">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "assess"}
          disabled={isRecording}
          onClick={() => setActiveTab("assess")}
          className={`${buttonBase} ${activeTab === "assess" ? buttonTones.blue : buttonTones.mist} min-h-11 disabled:opacity-50`}
        >
          Thử chấm câu
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "spike"}
          disabled={isRecording}
          onClick={() => setActiveTab("spike")}
          className={`${buttonBase} ${activeTab === "spike" ? buttonTones.blue : buttonTones.mist} min-h-11 disabled:opacity-50`}
        >
          40 bản Spike ({recordedSpikeCount}/40)
        </button>
      </div>

      {activeTab === "assess" ? (
        <section
          role="tabpanel"
          className="flex flex-col gap-6 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="reference-text" className="text-sm font-semibold text-ink">
                Câu tham chiếu (en-US)
              </label>
              {sentences.length > 0 ? (
                <select
                  aria-label="Chọn nhanh câu mẫu từ bộ 20 câu Spike"
                  value={
                    sentences.some((s) => s.text === referenceText) ? referenceText : ""
                  }
                  onChange={(e) => {
                    if (e.target.value) setReferenceText(e.target.value);
                  }}
                  className="min-h-11 w-full max-w-full min-w-0 truncate rounded-xl border border-ink/15 bg-white px-3 text-sm text-ink sm:w-auto"
                >
                  <option value="">Chọn câu mẫu…</option>
                  {sentences.map((s) => (
                    <option key={s.id} value={s.text}>
                      {s.id} · {s.text.slice(0, 48)}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <textarea
              id="reference-text"
              lang="en"
              rows={2}
              value={referenceText}
              onChange={(e) => setReferenceText(e.target.value)}
              className="w-full rounded-2xl border border-ink/15 bg-white px-4 py-3 text-base text-ink focus:border-azure"
              placeholder="Nhập câu tiếng Anh cần chấm phát âm…"
            />
          </div>

          {/* Hàng nút ghi âm / nghe lại / chấm */}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {!isRecording ? (
              <Button
                type="button"
                tone="outlineInk"
                onClick={startRecording}
                disabled={isScoring}
                className="min-h-13 w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
              >
                <Mic className="size-4" aria-hidden />
                {recordedWav ? "Ghi lại" : "Ghi âm"}
              </Button>
            ) : (
              <Button
                type="button"
                tone="orange"
                onClick={() => stopRecording("assess")}
                className="min-h-13 w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
              >
                <span
                  className={`inline-block size-2.5 rounded-full bg-white ${
                    prefersReducedMotion ? "" : "animate-pulse"
                  }`}
                  aria-hidden
                />
                <Square className="size-4" aria-hidden />
                Dừng ghi ({elapsedSeconds}s)
              </Button>
            )}

            <Button
              type="button"
              tone="blue"
              onClick={handleAssess}
              disabled={!recordedWav || isRecording || isScoring || quotaExceeded}
              className="min-h-13 w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
            >
              {isScoring ? (
                <>
                  <Loader2
                    className="size-4 animate-spin motion-reduce:animate-none"
                    aria-hidden
                  />
                  Đang chấm phát âm…
                </>
              ) : (
                <>
                  <Sparkles className="size-4" aria-hidden />
                  Chấm điểm
                </>
              )}
            </Button>

            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-ink/15 bg-mist px-4 text-sm font-semibold text-ink hover:bg-ink/5">
              <Upload className="size-4" aria-hidden />
              Nạp WAV 16 kHz
              <input
                type="file"
                accept="audio/wav,.wav"
                className="sr-only"
                onChange={(e) => {
                  void handleUploadWav(e.target.files?.[0] ?? null, "assess");
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {recordError ? <StateNotice tone="error">{recordError}</StateNotice> : null}

          {/* Nghe lại bản ghi */}
          <div className="rounded-2xl bg-mist p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Nghe lại bản ghi</span>
              {recordedWav ? (
                <span className="text-xs tabular-nums text-ink-soft">
                  {(recordedWav.durationMs / 1000).toFixed(2)} s ·{" "}
                  {Math.round(recordedWav.wavBytes.byteLength / 1024)} KB
                </span>
              ) : (
                <span className="text-xs text-ink-soft">Chưa có bản ghi</span>
              )}
            </div>
            {audioUrl ? (
              <audio controls src={audioUrl} className="mt-3 w-full" />
            ) : (
              <p className="mt-2 text-sm text-ink-soft">
                Bấm <strong>Ghi âm</strong> hoặc nạp một tệp WAV 16 kHz mono để nghe lại và chấm.
              </p>
            )}
          </div>

          {/* Thông báo lỗi + nút Chấm lại giữ nguyên bản ghi */}
          {scoreError ? (
            <StateNotice
              tone="error"
              action={
                recordedWav && !quotaExceeded ? (
                  <Button
                    type="button"
                    tone="blue"
                    onClick={handleAssess}
                    disabled={isScoring}
                    className="min-h-11"
                  >
                    <RotateCcw className="size-4" aria-hidden />
                    Chấm lại
                  </Button>
                ) : undefined
              }
            >
              {scoreError}
            </StateNotice>
          ) : null}

          {/* Kết quả chấm phát âm */}
          {result ? (
            <div className="flex flex-col gap-5 border-t border-ink/10 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-ink">Kết quả chấm</h2>
                <span className="text-xs tabular-nums text-ink-soft">
                  Nhà cung cấp: {result.provider} · {result.latencyMs} ms · {result.audioSeconds} s
                </span>
              </div>

              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <li className="rounded-2xl bg-mist p-4">
                  <p className="text-xs text-ink-soft">Tổng</p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                    {result.overall}
                  </p>
                </li>
                <li className="rounded-2xl bg-mist p-4">
                  <p className="text-xs text-ink-soft">Chính xác</p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                    {result.accuracy}
                  </p>
                </li>
                <li className="rounded-2xl bg-mist p-4">
                  <p className="text-xs text-ink-soft">Trôi chảy</p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                    {result.fluency}
                  </p>
                </li>
                <li className="rounded-2xl bg-mist p-4">
                  <p className="text-xs text-ink-soft">Đầy đủ</p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                    {result.completeness}
                  </p>
                </li>
                <li className="rounded-2xl bg-mist p-4">
                  <p className="text-xs text-ink-soft">Ngữ điệu</p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                    {result.prosody === null ? "—" : result.prosody}
                  </p>
                </li>
              </ul>

              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-ink">Chi tiết từng từ và âm vị IPA</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {result.words.map((word) => {
                    const meta = wordStatusMeta(word);
                    return (
                      <li
                        key={`${word.index}-${word.word}`}
                        className="rounded-2xl border border-ink/10 bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span lang="en" className="text-lg font-bold text-ink">
                            {word.word}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}
                          >
                            <WordStatusIcon errorType={meta.errorType} kind={meta.kind} />
                            {meta.label}
                            {word.score !== null ? ` · ${Math.round(word.score)}` : ""}
                          </span>
                        </div>

                        {word.startMs !== null && word.endMs !== null ? (
                          <p className="mt-1 text-xs tabular-nums text-ink-soft">
                            {word.startMs}–{word.endMs} ms
                          </p>
                        ) : null}

                        {word.phonemes.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {word.phonemes.map((p, idx) => (
                              <span
                                key={`${p.phoneme}-${idx}`}
                                className="rounded-lg bg-mist px-2 py-0.5 text-xs tabular-nums text-ink"
                              >
                                <span lang="en" className="font-mono">
                                  /{p.phoneme}/
                                </span>{" "}
                                {p.score !== null ? Math.round(p.score) : "—"}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <section
          role="tabpanel"
          className="flex flex-col gap-6 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                Ghi 40 bản kiểm chứng (Spike)
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                Tiến độ phiên này: <strong>{recordedSpikeCount} / 40</strong> bản đã ghi. Mỗi câu
                ghi 1 bản đọc đúng và 1 bản cố tình đọc sai lỗi dự định.
              </p>
            </div>
          </div>

          {activeSentence ? (
            <div className="flex flex-col gap-4 rounded-2xl bg-mist p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-ink">
                  {currentSpikeFileName}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    tone={selectedVariant === "correct" ? "blue" : "outlineInk"}
                    onClick={() => setSelectedVariant("correct")}
                    className="min-h-11"
                  >
                    Đọc đúng ({selectedSentenceId}-correct.wav)
                  </Button>
                  <Button
                    type="button"
                    tone={selectedVariant === "error" ? "orange" : "outlineInk"}
                    onClick={() => setSelectedVariant("error")}
                    className="min-h-11"
                  >
                    Cố tình sai ({selectedSentenceId}-error.wav)
                  </Button>
                </div>
              </div>

              <p lang="en" className="text-lg font-semibold text-ink">
                {activeSentence.text}
              </p>

              {activeSentence.planned_errors.length > 0 ? (
                <div className="text-sm text-ink-soft">
                  <p className="font-semibold text-ink">Lỗi dự định (dùng cho bản -error.wav):</p>
                  <ul className="mt-1 list-disc pl-5">
                    {activeSentence.planned_errors.map((err, idx) => (
                      <li key={`${err.index ?? idx}-${err.word ?? "sentence"}`}>
                        {err.word ? (
                          <span lang="en" className="font-semibold text-ink">
                            {err.word}
                          </span>
                        ) : (
                          <span className="font-semibold text-ink">Cả câu</span>
                        )}
                        : {err.note}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {!isRecording ? (
                  <Button
                    type="button"
                    tone="outlineInk"
                    onClick={startRecording}
                    className="min-h-11 w-full sm:w-auto"
                  >
                    <Mic className="size-4" aria-hidden />
                    {currentSpikeWav ? "Ghi lại bản này" : "Ghi âm bản này"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    tone="orange"
                    onClick={() => stopRecording("spike")}
                    className="min-h-11 w-full sm:w-auto"
                  >
                    <Square className="size-4" aria-hidden />
                    Dừng ghi ({elapsedSeconds}s)
                  </Button>
                )}

                {canSaveToSpike ? (
                  <Button
                    type="button"
                    tone="blue"
                    onClick={handleSaveSpikeToRepo}
                    disabled={!currentSpikeWav || savingSpike || isRecording}
                    className="min-h-11 w-full sm:w-auto"
                  >
                    {savingSpike ? (
                      <>
                        <Loader2
                          className="size-4 animate-spin motion-reduce:animate-none"
                          aria-hidden
                        />
                        Đang lưu…
                      </>
                    ) : (
                      <>
                        <Save className="size-4" aria-hidden />
                        Lưu vào spikes/
                      </>
                    )}
                  </Button>
                ) : null}

                <Button
                  type="button"
                  tone="mist"
                  onClick={handleDownloadSpikeWav}
                  disabled={!currentSpikeWav}
                  className="min-h-11 w-full sm:w-auto"
                >
                  <Download className="size-4" aria-hidden />
                  Tải file WAV
                </Button>
              </div>

              {currentSpikeAudioUrl ? (
                <audio controls src={currentSpikeAudioUrl} className="w-full" />
              ) : null}

              {spikeStatus ? (
                <StateNotice tone={spikeStatus.tone}>{spikeStatus.text}</StateNotice>
              ) : null}
            </div>
          ) : (
            <StateNotice tone="info">
              Không tìm thấy danh sách câu trong <code>spikes/pronunciation/data/sentences.json</code>.
            </StateNotice>
          )}

          {/* Danh sách 20 câu */}
          <ul className="divide-y divide-ink/10 rounded-2xl border border-ink/10">
            {sentences.map((s) => {
              const correctKey = `${s.id}-correct.wav`;
              const errorKey = `${s.id}-error.wav`;
              const isSelected = s.id === selectedSentenceId;
              return (
                <li
                  key={s.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    isSelected ? "bg-mist/60" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">
                      {s.id} ·{" "}
                      <span lang="en" className="font-semibold">
                        {s.text}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {s.planned_errors
                        .map((e) => `${e.word ?? "Cả câu"}: ${e.note}`)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSentenceId(s.id);
                        setSelectedVariant("correct");
                      }}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${
                        savedSpikeKeys[correctKey] || spikeRecordings[correctKey]
                          ? "border-good/30 bg-good/10 text-good"
                          : "border-ink/15 bg-white text-ink"
                      }`}
                    >
                      {s.id}-correct
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSentenceId(s.id);
                        setSelectedVariant("error");
                      }}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-semibold ${
                        savedSpikeKeys[errorKey] || spikeRecordings[errorKey]
                          ? "border-good/30 bg-good/10 text-good"
                          : "border-ink/15 bg-white text-ink"
                      }`}
                    >
                      {s.id}-error
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
