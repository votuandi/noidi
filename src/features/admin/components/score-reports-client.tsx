"use client";

import { useMemo, useRef, useState } from "react";
import { CheckCircle2, Clock, Loader2, Volume2 } from "lucide-react";
import {
  getScoreReportDetailAction,
  updateScoreReportAction,
  type GetScoreReportDetailActionResult,
  type UpdateScoreReportActionResult,
} from "../../../app/admin/score-reports/actions";
import { Button } from "../../../components/ui/button";
import { adminCopy, formatAdminDate } from "../../../content/admin";
import {
  collectAvailablePhonemes,
  filterScoreReports,
  isScoreReportReason,
  SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH,
  SCORE_REPORT_REASONS,
  type AdminScoreReportDetail,
  type AdminScoreReportSummary,
  type ScoreReportReason,
  type ScoreReportStatus,
} from "../../../lib/scoring/score-reports";
import { PronunciationFeedback } from "../../scoring/components/pronunciation-feedback";
import { StateNotice } from "./state-notice";

const copy = adminCopy.scoreReportsPage;

export function formatReasonLabel(reason: string): string {
  if (isScoreReportReason(reason)) {
    return copy.reasons[reason];
  }
  return reason;
}

export function applyUpdatedReportToList(
  reports: readonly AdminScoreReportSummary[],
  updated: AdminScoreReportDetail,
): AdminScoreReportSummary[] {
  return reports.map((item) =>
    item.id === updated.id
      ? {
          ...item,
          status: updated.status,
          adminNote: updated.adminNote,
          reviewedAt: updated.reviewedAt,
          hasRecording: updated.hasRecording,
        }
      : item,
  );
}

export async function loadScoreReportDetail(
  reportId: string,
  action: (id: string) => Promise<GetScoreReportDetailActionResult> = getScoreReportDetailAction,
): Promise<GetScoreReportDetailActionResult> {
  try {
    return await action(reportId);
  } catch {
    return { ok: false, message: copy.loadError };
  }
}

export async function saveScoreReportUpdate(
  input: { id: string; status: ScoreReportStatus; adminNote: string | null },
  action: (payload: {
    id: string;
    status: ScoreReportStatus;
    adminNote: string | null;
  }) => Promise<UpdateScoreReportActionResult> = updateScoreReportAction,
): Promise<UpdateScoreReportActionResult> {
  try {
    return await action(input);
  } catch {
    return { ok: false, message: copy.saveError };
  }
}

function StatusBadge({ status }: { status: ScoreReportStatus }) {
  const isReviewed = status === "reviewed";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isReviewed
          ? "border-good/25 bg-good/10 text-good"
          : "border-warn/25 bg-warn/10 text-warn"
      }`}
    >
      {isReviewed ? (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      ) : (
        <Clock className="size-3.5" aria-hidden="true" />
      )}
      {isReviewed ? copy.statuses.reviewed : copy.statuses.new}
    </span>
  );
}

export interface ScoreReportsClientProps {
  initialReports: AdminScoreReportSummary[];
  initialDetail: AdminScoreReportDetail | null;
}

export function ScoreReportsClient({
  initialReports,
  initialDetail,
}: ScoreReportsClientProps) {
  const [reports, setReports] = useState<AdminScoreReportSummary[]>(initialReports);
  const [statusFilter, setStatusFilter] = useState<"all" | ScoreReportStatus>("all");
  const [reasonFilter, setReasonFilter] = useState<"all" | ScoreReportReason>("all");
  const [phonemeFilter, setPhonemeFilter] = useState<string>("all");

  const initialSelectedId = initialDetail?.id ?? initialReports[0]?.id ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const selectedIdRef = useRef<string | null>(initialSelectedId);
  const detailRequestIdRef = useRef(0);
  const [detail, setDetail] = useState<AdminScoreReportDetail | null>(initialDetail);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [adminNote, setAdminNote] = useState<string>(initialDetail?.adminNote ?? "");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const availablePhonemes = useMemo(
    () => collectAvailablePhonemes(reports),
    [reports],
  );

  const counts = useMemo(() => {
    let newCount = 0;
    let reviewedCount = 0;
    for (const item of reports) {
      if (item.status === "reviewed") reviewedCount += 1;
      else newCount += 1;
    }
    return { all: reports.length, new: newCount, reviewed: reviewedCount };
  }, [reports]);

  const filteredReports = useMemo(
    () =>
      filterScoreReports(reports, {
        status: statusFilter,
        reason: reasonFilter,
        phoneme: phonemeFilter,
      }),
    [reports, statusFilter, reasonFilter, phonemeFilter],
  );

  const hasActiveFilters =
    statusFilter !== "all" || reasonFilter !== "all" || phonemeFilter !== "all";

  const clearFilters = () => {
    setStatusFilter("all");
    setReasonFilter("all");
    setPhonemeFilter("all");
  };

  const handleSelectReport = async (reportId: string) => {
    const reqId = ++detailRequestIdRef.current;
    selectedIdRef.current = reportId;
    setSelectedId(reportId);
    setLoadError(null);
    setSaveMessage(null);
    setSaveError(null);
    setLoadingDetail(true);

    const res = await loadScoreReportDetail(reportId);
    if (detailRequestIdRef.current !== reqId) return;
    setLoadingDetail(false);

    if (res.ok) {
      setDetail(res.detail);
      setAdminNote(res.detail.adminNote ?? "");
    } else {
      setLoadError(res.message);
    }
  };

  const handleSave = async (nextStatus: ScoreReportStatus) => {
    if (!detail || saving || selectedIdRef.current !== detail.id) return;
    const savedId = detail.id;
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    const res = await saveScoreReportUpdate({
      id: savedId,
      status: nextStatus,
      adminNote: adminNote.trim() || null,
    });
    setSaving(false);

    if (res.ok) {
      setReports((prev) => applyUpdatedReportToList(prev, res.report));
      if (selectedIdRef.current === savedId) {
        setDetail(res.report);
        setAdminNote(res.report.adminNote ?? "");
        setSaveMessage(copy.savedNotice);
      }
    } else if (selectedIdRef.current === savedId) {
      setSaveError(res.message);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-ink-soft">{copy.description}</p>

      {/* Bộ lọc */}
      <section className="flex flex-col gap-4 rounded-3xl border border-ink/10 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={copy.statusFilterAria}
            className="flex flex-wrap items-center gap-2"
          >
            {(["all", "new", "reviewed"] as const).map((statusKey) => {
              const active = statusFilter === statusKey;
              const count = counts[statusKey];
              return (
                <button
                  key={statusKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(statusKey)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-[0.98] motion-reduce:transform-none ${
                    active
                      ? "border-azure bg-azure/10 text-ink"
                      : "border-ink/15 bg-white text-ink-soft hover:bg-mist hover:text-ink"
                  }`}
                >
                  <span>{copy.statuses[statusKey]}</span>
                  <span className="text-xs opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-11 items-center rounded-full px-3.5 py-2 text-sm font-semibold text-azure transition hover:bg-azure/10"
            >
              {copy.clearFilters}
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="score-report-reason-filter"
              className="text-xs font-semibold text-ink-soft"
            >
              {copy.reasonLabel}
            </label>
            <select
              id="score-report-reason-filter"
              value={reasonFilter}
              onChange={(e) =>
                setReasonFilter(e.target.value as "all" | ScoreReportReason)
              }
              className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink focus:border-azure"
            >
              <option value="all">{copy.reasons.all}</option>
              {SCORE_REPORT_REASONS.map((reasonKey) => (
                <option key={reasonKey} value={reasonKey}>
                  {copy.reasons[reasonKey]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="score-report-phoneme-filter"
              className="text-xs font-semibold text-ink-soft"
            >
              {copy.phonemeLabel}
            </label>
            <select
              id="score-report-phoneme-filter"
              value={phonemeFilter}
              onChange={(e) => setPhonemeFilter(e.target.value)}
              className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink focus:border-azure"
            >
              <option value="all">{copy.allPhonemes}</option>
              {availablePhonemes.map((phoneme) => (
                <option key={phoneme} value={phoneme}>
                  /{phoneme}/
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {reports.length === 0 ? (
        <StateNotice>{copy.emptyAll}</StateNotice>
      ) : filteredReports.length === 0 ? (
        <StateNotice
          action={
            <Button tone="mist" onClick={clearFilters}>
              {copy.clearFilters}
            </Button>
          }
        >
          {copy.emptyFiltered}
        </StateNotice>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
          {/* Cột trái: Danh sách báo cáo */}
          <div className="flex flex-col gap-3 xl:max-h-[48rem] xl:overflow-y-auto xl:pr-1">
            {filteredReports.map((item) => {
              const isSelected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectReport(item.id)}
                  className={`flex min-h-11 w-full flex-col gap-2 rounded-2xl border p-4 text-left transition active:scale-[0.99] motion-reduce:transform-none ${
                    isSelected
                      ? "border-azure bg-mist/40 ring-2 ring-azure/20"
                      : "border-ink/10 bg-white hover:bg-mist/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={item.status} />
                      <span className="text-xs text-ink-soft">
                        {formatAdminDate(item.createdAt)}
                      </span>
                    </div>
                    {item.hasRecording ? (
                      <span
                        title={copy.hasRecordingBadge}
                        aria-label={copy.hasRecordingBadge}
                        className="inline-flex items-center text-azure"
                      >
                        <Volume2 className="size-4" aria-hidden="true" />
                      </span>
                    ) : null}
                  </div>

                  <p
                    lang="en"
                    className="line-clamp-2 text-sm font-semibold text-ink"
                  >
                    {item.referenceText || item.segmentId}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                    <span>{formatReasonLabel(item.reason)}</span>
                    {item.overall !== null ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-ink">
                          {Math.round(item.overall)}/100
                        </span>
                      </>
                    ) : null}
                  </div>

                  {item.phonemes.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {item.phonemes.slice(0, 6).map((phoneme) => (
                        <span
                          key={phoneme}
                          className="rounded-full bg-mist px-2 py-0.5 font-mono text-xs text-ink"
                        >
                          /{phoneme}/
                        </span>
                      ))}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Cột phải: Chi tiết báo cáo */}
          <section className="flex flex-col gap-6 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6">
            {loadingDetail ? (
              <div
                role="status"
                className="flex items-center gap-2.5 py-8 text-sm text-ink-soft"
              >
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>{copy.loadingDetail}</span>
              </div>
            ) : loadError ? (
              <StateNotice tone="error">{loadError}</StateNotice>
            ) : !detail ? (
              <p className="py-8 text-sm text-ink-soft">{copy.selectPrompt}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-4">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-display text-xl font-bold text-ink">
                      {copy.detailTitle}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
                      <span className="whitespace-nowrap">
                        {formatAdminDate(detail.createdAt)}
                      </span>
                      {detail.lessonTitle ? (
                        <span>
                          {copy.lessonLabel}: {detail.lessonTitle}
                          {detail.lessonCefr ? ` (${detail.lessonCefr})` : ""}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <StatusBadge status={detail.status} />
                </div>

                {/* Câu tham chiếu */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-ink-soft">
                    {copy.referenceLabel}
                  </span>
                  <p lang="en" className="text-lg font-semibold text-ink">
                    {detail.referenceText || detail.segmentId}
                  </p>
                </div>

                {/* Lý do & ghi chú của người học */}
                <div className="grid grid-cols-1 gap-4 rounded-2xl bg-mist/40 p-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {copy.reasonSectionLabel}
                    </span>
                    <p className="text-sm font-semibold text-ink">
                      {formatReasonLabel(detail.reason)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {copy.learnerNoteLabel}
                    </span>
                    <p className="text-sm text-ink">
                      {detail.note ?? (
                        <span className="text-ink-soft">{copy.noLearnerNote}</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Điểm chi tiết */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-soft">
                    {copy.scoresLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {[
                      {
                        label: copy.scoreDimensions.overall,
                        value: detail.assessment.overall,
                      },
                      {
                        label: copy.scoreDimensions.accuracy,
                        value: detail.assessment.accuracy,
                      },
                      {
                        label: copy.scoreDimensions.fluency,
                        value: detail.assessment.fluency,
                      },
                      {
                        label: copy.scoreDimensions.completeness,
                        value: detail.assessment.completeness,
                      },
                      {
                        label: copy.scoreDimensions.prosody,
                        value: detail.assessment.prosody,
                      },
                    ].map((metric) => (
                      <div
                        key={metric.label}
                        className="flex flex-col justify-between gap-1 rounded-2xl border border-ink/10 bg-mist/30 px-3 py-2.5"
                      >
                        <span className="text-xs text-ink-soft">{metric.label}</span>
                        <span className="text-base font-bold tabular-nums text-ink">
                          {metric.value !== null ? Math.round(metric.value) : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bản ghi giọng nói */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-soft">
                    {copy.recordingLabel}
                  </span>
                  {detail.recordingUrl ? (
                    <div className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-mist/30 p-4">
                      <audio
                        key={detail.id}
                        controls
                        preload="none"
                        src={detail.recordingUrl}
                        aria-label={copy.recordingAudioAria}
                        className="w-full"
                      />
                      <p className="text-xs text-ink-soft">
                        {copy.recordingTtlNote}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-mist/50 p-4 text-sm text-ink-soft">
                      {copy.noRecording}
                    </div>
                  )}
                </div>

                {/* Kết quả chấm theo từ và âm vị */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-soft">
                    {copy.feedbackLabel}
                  </span>
                  <PronunciationFeedback
                    key={detail.id}
                    result={detail.assessment}
                    threshold={detail.threshold}
                    levelKey={detail.levelKey}
                    userAudioUrl={detail.recordingUrl}
                  />
                </div>

                {/* Ghi chú admin & trạng thái */}
                <div className="flex flex-col gap-3 border-t border-ink/10 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="admin-score-report-note"
                      className="text-sm font-bold text-ink"
                    >
                      {copy.adminNoteLabel}
                    </label>
                    <span className="text-xs text-ink-soft">
                      {adminNote.length}/{SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="admin-score-report-note"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    maxLength={SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH}
                    rows={3}
                    placeholder={copy.adminNotePlaceholder}
                    className="w-full rounded-2xl border border-ink/15 bg-white px-4 py-3 text-sm text-ink placeholder:text-ink-soft focus:border-azure"
                  />

                  {saveMessage ? (
                    <p
                      role="status"
                      className="text-sm font-semibold text-good"
                    >
                      {saveMessage}
                    </p>
                  ) : null}

                  {saveError ? (
                    <p role="alert" className="text-sm font-semibold text-bad">
                      {saveError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      tone={detail.status === "new" ? "blue" : "mist"}
                      disabled={saving}
                      onClick={() =>
                        handleSave(detail.status === "new" ? "reviewed" : "new")
                      }
                    >
                      {saving
                        ? copy.saving
                        : detail.status === "new"
                          ? copy.markReviewed
                          : copy.markNew}
                    </Button>
                    <Button
                      tone="mist"
                      disabled={saving}
                      onClick={() => handleSave(detail.status)}
                    >
                      {saving ? copy.saving : copy.saveNote}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
