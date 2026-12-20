"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileEdit,
  Loader2,
  Plus,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  deleteErrorRuleAction,
  saveErrorRuleAction,
  setErrorRuleStatusAction,
} from "@/app/admin/error-rules/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { TtsAvailability } from "@/features/admin/error-rules";
import {
  COMMON_VN_PHONEMES,
  MATCH_ERROR_TYPES,
  MATCH_POSITIONS,
  countSentences,
  normalizeRulePhoneme,
  slugifyRuleTitle,
  type ErrorRuleDrill,
  type ErrorRuleMatch,
  type ErrorRuleMinimalPair,
  type MatchErrorType,
  type MatchPosition,
  type RuleOverlapWarning,
  type VnErrorRuleRecord,
} from "@/lib/scoring/error-rules";
import { StateNotice } from "./state-notice";

const copy = adminCopy.errorRulesPage;
const ed = copy.editor;

function mediaUrlFromPath(audioPath: string): string {
  return `/media/lessons/${audioPath.split("/").map(encodeURIComponent).join("/")}`;
}

function defaultPairs(): ErrorRuleMinimalPair[] {
  return [
    {
      wordA: "",
      ipaA: "",
      wordB: "",
      ipaB: "",
      audioPathA: null,
      audioPathB: null,
    },
  ];
}

function defaultDrills(): ErrorRuleDrill[] {
  return [
    { id: "d1", text: "", targetWord: "", audioPath: null },
    { id: "d2", text: "", targetWord: "", audioPath: null },
    { id: "d3", text: "", targetWord: "", audioPath: null },
  ];
}

function padThreeDrills(drills: ErrorRuleDrill[] | undefined): ErrorRuleDrill[] {
  const base = drills ? [...drills] : [];
  while (base.length < 3) {
    base.push({ id: `d${base.length + 1}`, text: "", targetWord: "", audioPath: null });
  }
  return base.slice(0, 3);
}

export function ErrorRuleEditor({
  rule,
  ttsAvailability,
  initialOverlaps,
  initialSuccessMessage,
  onSaved,
  onDeleted,
}: {
  rule: VnErrorRuleRecord | null;
  ttsAvailability: TtsAvailability;
  initialOverlaps?: RuleOverlapWarning[];
  initialSuccessMessage?: string | null;
  onSaved: (
    saved: VnErrorRuleRecord,
    overlaps?: RuleOverlapWarning[],
    message?: string,
  ) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const isNew = rule === null;
  const [titleVi, setTitleVi] = useState(rule?.titleVi ?? "");
  const [slug, setSlug] = useState(rule?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [priority, setPriority] = useState(String(rule?.priority ?? 100));
  const [explainVi, setExplainVi] = useState(rule?.explainVi ?? "");
  const [tipVi, setTipVi] = useState(rule?.tipVi ?? "");

  const [phonemes, setPhonemes] = useState<string[]>(rule?.match.phonemes ?? ["s"]);
  const [customPhoneme, setCustomPhoneme] = useState("");
  const [position, setPosition] = useState<MatchPosition>(rule?.match.position ?? "final");
  const [errorType, setErrorType] = useState<MatchErrorType>(
    rule?.match.errorType ?? "missing_sound",
  );
  const [maxScore, setMaxScore] = useState(String(rule?.match.maxScore ?? 60));
  const [inCluster, setInCluster] = useState(Boolean(rule?.match.inCluster));

  const [minimalPairs, setMinimalPairs] = useState<ErrorRuleMinimalPair[]>(
    rule?.minimalPairs.length ? rule.minimalPairs : defaultPairs(),
  );
  const [drills, setDrills] = useState<ErrorRuleDrill[]>(
    rule ? padThreeDrills(rule.drills) : defaultDrills(),
  );

  const [saving, setSaving] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(
    initialSuccessMessage ?? null,
  );
  const [overlaps, setOverlaps] = useState<RuleOverlapWarning[]>(
    initialOverlaps ?? [],
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const sentenceCount = countSentences(explainVi);
  const parsedMaxScore = Number.parseInt(maxScore, 10);
  const matchPreview: ErrorRuleMatch = {
    phonemes,
    position,
    errorType,
    maxScore: Number.isNaN(parsedMaxScore) ? 60 : parsedMaxScore,
    ...(inCluster ? { inCluster: true } : {}),
  };

  function handleTitleChange(value: string) {
    setTitleVi(value);
    if (!slugTouched) {
      setSlug(slugifyRuleTitle(value));
    }
  }

  function togglePhoneme(symbol: string) {
    setPhonemes((prev) =>
      prev.includes(symbol) ? prev.filter((item) => item !== symbol) : [...prev, symbol],
    );
  }

  function handleAddCustomPhoneme() {
    const parts = customPhoneme
      .split(",")
      .map((item) => normalizeRulePhoneme(item))
      .filter(Boolean);
    if (parts.length === 0) return;
    setPhonemes((prev) => Array.from(new Set([...prev, ...parts])));
    setCustomPhoneme("");
  }

  function playAudio(audioPath: string | null) {
    if (!audioPath) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(mediaUrlFromPath(audioPath));
    audioRef.current = audio;
    void audio.play().catch(() => {
      setErrorMessage("Không phát được tệp audio trên trình duyệt.");
    });
  }

  async function requestTts(
    slot: string,
    text: string,
    options?: { silentError?: boolean },
  ): Promise<{ audioPath: string | null; error?: string }> {
    const effectiveSlug = slug.trim() || slugifyRuleTitle(titleVi) || "draft-rule";
    if (!text.trim()) {
      const msg = "Cần nhập chữ tiếng Anh trước khi tạo audio.";
      if (!options?.silentError) setErrorMessage(msg);
      return { audioPath: null, error: msg };
    }
    if (!options?.silentError) setErrorMessage(null);
    setBusySlot(slot);
    try {
      const response = await fetch("/api/admin/error-rules/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: effectiveSlug, slot, text: text.trim() }),
      });
      const json = (await response.json().catch(() => null)) as
        | { audioPath?: string; message?: string }
        | null;
      if (!response.ok || !json?.audioPath) {
        const msg = json?.message ?? "Không tạo được audio.";
        if (!options?.silentError) setErrorMessage(msg);
        return { audioPath: null, error: msg };
      }
      return { audioPath: json.audioPath };
    } catch {
      const msg = "Lỗi kết nối khi gọi dịch vụ tạo audio.";
      if (!options?.silentError) setErrorMessage(msg);
      return { audioPath: null, error: msg };
    } finally {
      setBusySlot(null);
    }
  }

  async function handleGeneratePairAudio(index: number, side: "A" | "B") {
    const pair = minimalPairs[index];
    if (!pair) return;
    const text = side === "A" ? pair.wordA : pair.wordB;
    const { audioPath } = await requestTts(`pair_${index}_${side.toLowerCase()}`, text);
    if (!audioPath) return;
    setMinimalPairs((prev) =>
      prev.map((item, i) =>
        i === index
          ? side === "A"
            ? { ...item, audioPathA: audioPath }
            : { ...item, audioPathB: audioPath }
          : item,
      ),
    );
  }

  async function handleGenerateDrillAudio(index: number) {
    const drill = drills[index];
    if (!drill) return;
    const { audioPath } = await requestTts(`d${index + 1}`, drill.text);
    if (!audioPath) return;
    setDrills((prev) =>
      prev.map((item, i) => (i === index ? { ...item, audioPath } : item)),
    );
  }

  async function handleGenerateAllAudio() {
    setGeneratingAll(true);
    setErrorMessage(null);
    const batchErrors: string[] = [];
    const pairsSnapshot = minimalPairs;
    const drillsSnapshot = drills;

    try {
      for (let i = 0; i < pairsSnapshot.length; i += 1) {
        const pair = pairsSnapshot[i]!;
        if (pair.wordA.trim() && !pair.audioPathA) {
          const resA = await requestTts(`pair_${i}_a`, pair.wordA, { silentError: true });
          if (resA.audioPath) {
            const pathA = resA.audioPath;
            setMinimalPairs((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, audioPathA: pathA } : item)),
            );
          } else if (resA.error) {
            batchErrors.push(`Cặp từ #${i + 1} (A): ${resA.error}`);
          }
        }
        if (pair.wordB.trim() && !pair.audioPathB) {
          const resB = await requestTts(`pair_${i}_b`, pair.wordB, { silentError: true });
          if (resB.audioPath) {
            const pathB = resB.audioPath;
            setMinimalPairs((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, audioPathB: pathB } : item)),
            );
          } else if (resB.error) {
            batchErrors.push(`Cặp từ #${i + 1} (B): ${resB.error}`);
          }
        }
      }

      for (let i = 0; i < drillsSnapshot.length; i += 1) {
        const drill = drillsSnapshot[i]!;
        if (drill.text.trim() && !drill.audioPath) {
          const resD = await requestTts(`d${i + 1}`, drill.text, { silentError: true });
          if (resD.audioPath) {
            const pathD = resD.audioPath;
            setDrills((prev) =>
              prev.map((item, idx) => (idx === i ? { ...item, audioPath: pathD } : item)),
            );
          } else if (resD.error) {
            batchErrors.push(`Câu luyện #${i + 1}: ${resD.error}`);
          }
        }
      }

      if (batchErrors.length > 0) {
        setErrorMessage(batchErrors[0]!);
      }
    } finally {
      setGeneratingAll(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setFieldErrors({});
    setOverlaps([]);

    try {
      const result = await saveErrorRuleAction({
        ...(rule ? { id: rule.id } : {}),
        slug: slug.trim(),
        priority: Number.parseInt(priority, 10),
        match: matchPreview,
        titleVi,
        explainVi,
        tipVi,
        minimalPairs,
        drills,
      });

      if (!result.ok) {
        setErrorMessage(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        return;
      }

      setOverlaps(result.overlaps);
      setSuccessMessage(ed.saved);
      onSaved(result.rule, result.overlaps, ed.saved);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus() {
    if (!rule) return;
    setTogglingStatus(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const nextStatus = rule.status === "approved" ? "draft" : "approved";
      const result = await setErrorRuleStatusAction({ id: rule.id, status: nextStatus });
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      setSuccessMessage(
        nextStatus === "approved"
          ? "Đã chuyển luật sang trạng thái Đã duyệt."
          : "Đã đưa luật về trạng thái Nháp.",
      );
      onSaved(result.rule);
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleConfirmDelete() {
    if (!rule) return;
    setDeleting(true);
    setErrorMessage(null);
    try {
      const result = await deleteErrorRuleAction({ id: rule.id });
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      onDeleted(result.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-6 rounded-3xl border border-ink/10 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">
            {isNew ? ed.createTitle : ed.editTitle}
          </h2>
          {rule ? (
            <p className="mt-1 text-xs text-ink-soft">
              Slug: <span className="font-mono text-ink">{rule.slug}</span>
              {rule.approvedByEmail ? ` · Duyệt bởi ${rule.approvedByEmail}` : ""}
            </p>
          ) : null}
        </div>
        {rule ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              rule.status === "approved"
                ? "bg-good/15 text-good"
                : "bg-warn/15 text-warn"
            }`}
          >
            {rule.status === "approved" ? (
              <CheckCircle2 className="size-3.5" aria-hidden />
            ) : (
              <FileEdit className="size-3.5" aria-hidden />
            )}
            {rule.status === "approved"
              ? copy.statusLabels.approved
              : copy.statusLabels.draft}
          </span>
        ) : null}
      </div>

      {errorMessage ? <StateNotice tone="error">{errorMessage}</StateNotice> : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-good/30 bg-good/10 px-4 py-3 text-sm font-medium text-ink"
        >
          <CheckCircle2 className="size-4 shrink-0 text-good" aria-hidden />
          <span>{successMessage}</span>
        </div>
      ) : null}

      {overlaps.length > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm text-ink"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4 shrink-0 text-warn" aria-hidden />
            <span>{ed.overlapWarningTitle}</span>
          </div>
          <ul className="list-disc pl-5 text-xs text-ink-soft">
            {overlaps.map((item) => (
              <li key={item.ruleId}>
                <strong className="text-ink">{item.titleVi}</strong> ({copy.statusLabels[item.status]}) — {item.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Thông tin cơ bản */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="rule-title" className="block text-sm font-semibold text-ink">
            {ed.titleLabel}
          </label>
          <input
            id="rule-title"
            type="text"
            required
            value={titleVi}
            onChange={(event) => handleTitleChange(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2 text-sm text-ink"
          />
          {fieldErrors.titleVi ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.titleVi}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="rule-slug" className="block text-sm font-semibold text-ink">
            {ed.slugLabel}
          </label>
          <input
            id="rule-slug"
            type="text"
            required
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
            className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2 font-mono text-sm text-ink"
          />
          {fieldErrors.slug ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.slug}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="rule-priority" className="block text-sm font-semibold text-ink">
            {ed.priorityLabel}
          </label>
          <input
            id="rule-priority"
            type="number"
            min={1}
            max={1000}
            required
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2 font-mono text-sm text-ink"
          />
          {fieldErrors.priority ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.priority}</p>
          ) : null}
        </div>
      </div>

      {/* Giải thích & Mẹo */}
      <div className="flex flex-col gap-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rule-explain" className="text-sm font-semibold text-ink">
              {ed.explainLabel}
            </label>
            <span
              className={`text-xs font-semibold ${
                sentenceCount > 2 ? "text-bad" : "text-ink-soft"
              }`}
            >
              {ed.sentenceCount(sentenceCount)}
            </span>
          </div>
          <textarea
            id="rule-explain"
            rows={2}
            required
            value={explainVi}
            onChange={(event) => setExplainVi(event.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink"
          />
          {fieldErrors.explainVi ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.explainVi}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="rule-tip" className="block text-sm font-semibold text-ink">
            {ed.tipLabel}
          </label>
          <textarea
            id="rule-tip"
            rows={2}
            required
            value={tipVi}
            onChange={(event) => setTipVi(event.target.value)}
            className="mt-1.5 w-full rounded-2xl border border-ink/15 bg-white px-4 py-2.5 text-sm text-ink"
          />
          {fieldErrors.tipVi ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.tipVi}</p>
          ) : null}
        </div>
      </div>

      {/* Điều kiện khớp */}
      <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl bg-mist/60 p-4 sm:p-5">
        <legend className="px-1 font-display text-base font-bold text-ink">
          {ed.matchHeading}
        </legend>

        <div>
          <span className="block text-sm font-semibold text-ink">{ed.phonemesLabel}</span>
          <p className="mt-0.5 text-xs text-ink-soft">{ed.phonemesHint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {COMMON_VN_PHONEMES.map((symbol) => {
              const active = phonemes.includes(symbol);
              return (
                <button
                  key={symbol}
                  type="button"
                  aria-pressed={active}
                  onClick={() => togglePhoneme(symbol)}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 font-mono text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
                    active
                      ? "bg-azure text-white"
                      : "border border-ink/15 bg-white text-ink hover:bg-mist"
                  }`}
                >
                  {symbol === "*" ? "*" : `/${symbol}/`}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="custom-phoneme-input" className="sr-only">
              {ed.customPhonemePlaceholder}
            </label>
            <input
              id="custom-phoneme-input"
              type="text"
              value={customPhoneme}
              onChange={(event) => setCustomPhoneme(event.target.value)}
              placeholder={ed.customPhonemePlaceholder}
              className="min-h-11 flex-1 rounded-2xl border border-ink/15 bg-white px-4 py-2 font-mono text-sm text-ink"
            />
            <Button
              tone="outlineInk"
              onClick={handleAddCustomPhoneme}
              className="min-h-11 px-4 text-sm"
            >
              Thêm âm vị
            </Button>
          </div>
          {fieldErrors.match ? (
            <p className="mt-1 text-xs text-bad">{fieldErrors.match}</p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="match-position" className="block text-sm font-semibold text-ink">
              {ed.positionLabel}
            </label>
            <select
              id="match-position"
              value={position}
              onChange={(event) => setPosition(event.target.value as MatchPosition)}
              className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink"
            >
              {MATCH_POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {copy.positions[pos]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="match-error-type" className="block text-sm font-semibold text-ink">
              {ed.errorTypeLabel}
            </label>
            <select
              id="match-error-type"
              value={errorType}
              onChange={(event) => setErrorType(event.target.value as MatchErrorType)}
              className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink"
            >
              {MATCH_ERROR_TYPES.map((type) => (
                <option key={type} value={type}>
                  {copy.errorTypes[type]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="match-max-score" className="block text-sm font-semibold text-ink">
              {ed.maxScoreLabel}
            </label>
            <input
              id="match-max-score"
              type="number"
              min={1}
              max={99}
              value={maxScore}
              onChange={(event) => setMaxScore(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-2xl border border-ink/15 bg-white px-3.5 py-2 font-mono text-sm text-ink"
            />
          </div>
        </div>

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={inCluster}
            onChange={(event) => setInCluster(event.target.checked)}
            className="size-4 accent-azure"
          />
          <span>{ed.inClusterLabel}</span>
        </label>

        <div className="min-w-0">
          <span className="block text-xs font-semibold text-ink-soft">
            {ed.matchPreviewLabel}
          </span>
          <pre className="mt-1 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-2xl border border-ink/10 bg-white p-3 font-mono text-xs text-ink">
            {JSON.stringify(matchPreview)}
          </pre>
        </div>
      </fieldset>

      {!ttsAvailability.available ? (
        <StateNotice tone="info">{ed.ttsUnavailable}</StateNotice>
      ) : null}

      {/* Cặp từ tối thiểu */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-ink">
            {ed.minimalPairsHeading}
          </h3>
          <Button
            tone="mist"
            onClick={() =>
              setMinimalPairs((prev) => [
                ...prev,
                { wordA: "", ipaA: "", wordB: "", ipaB: "", audioPathA: null, audioPathB: null },
              ])
            }
            className="min-h-11 px-4 text-xs"
          >
            <Plus className="size-3.5" aria-hidden />
            {ed.addPair}
          </Button>
        </div>
        {fieldErrors.minimalPairs ? (
          <p className="text-xs text-bad">{fieldErrors.minimalPairs}</p>
        ) : null}

        <div className="flex flex-col gap-3">
          {minimalPairs.map((pair, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-mist/40 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor={`pair-${idx}-a`}
                    className="text-xs font-semibold text-ink"
                  >
                    {ed.wordALabel} #{idx + 1}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      id={`pair-${idx}-a`}
                      type="text"
                      lang="en"
                      placeholder="work"
                      value={pair.wordA}
                      onChange={(event) => {
                        const value = event.target.value;
                        setMinimalPairs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, wordA: value, audioPathA: null } : item,
                          ),
                        );
                      }}
                      className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
                    />
                    <input
                      aria-label={`${ed.ipaALabel} #${idx + 1}`}
                      type="text"
                      placeholder="/wɜːrk/"
                      value={pair.ipaA ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setMinimalPairs((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ipaA: value } : item)),
                        );
                      }}
                      className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3 py-2 font-mono text-xs text-ink"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!ttsAvailability.available || busySlot !== null || generatingAll}
                      onClick={() => void handleGeneratePairAudio(idx, "A")}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-mist disabled:opacity-50"
                    >
                      {busySlot === `pair_${idx}_a` ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : null}
                      {ed.generateAudio}
                    </button>
                    {pair.audioPathA ? (
                      <button
                        type="button"
                        onClick={() => playAudio(pair.audioPathA)}
                        aria-label={`${ed.playAudio} ${pair.wordA}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-good/15 px-3.5 text-xs font-semibold text-good hover:bg-good/25"
                      >
                        <Volume2 className="size-3.5" aria-hidden />
                        {ed.playAudio}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label
                    htmlFor={`pair-${idx}-b`}
                    className="text-xs font-semibold text-ink"
                  >
                    {ed.wordBLabel} #{idx + 1}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      id={`pair-${idx}-b`}
                      type="text"
                      lang="en"
                      placeholder="works"
                      value={pair.wordB}
                      onChange={(event) => {
                        const value = event.target.value;
                        setMinimalPairs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, wordB: value, audioPathB: null } : item,
                          ),
                        );
                      }}
                      className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
                    />
                    <input
                      aria-label={`${ed.ipaBLabel} #${idx + 1}`}
                      type="text"
                      placeholder="/wɜːrks/"
                      value={pair.ipaB ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setMinimalPairs((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ipaB: value } : item)),
                        );
                      }}
                      className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3 py-2 font-mono text-xs text-ink"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!ttsAvailability.available || busySlot !== null || generatingAll}
                      onClick={() => void handleGeneratePairAudio(idx, "B")}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-mist disabled:opacity-50"
                    >
                      {busySlot === `pair_${idx}_b` ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : null}
                      {ed.generateAudio}
                    </button>
                    {pair.audioPathB ? (
                      <button
                        type="button"
                        onClick={() => playAudio(pair.audioPathB)}
                        aria-label={`${ed.playAudio} ${pair.wordB}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-good/15 px-3.5 text-xs font-semibold text-good hover:bg-good/25"
                      >
                        <Volume2 className="size-3.5" aria-hidden />
                        {ed.playAudio}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              {minimalPairs.length > 1 ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setMinimalPairs((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-bad hover:underline"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    {ed.removePair}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* 3 câu luyện ngắn */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-ink">
            {ed.drillsHeading}
          </h3>
          <Button
            tone="mist"
            disabled={!ttsAvailability.available || busySlot !== null || generatingAll}
            onClick={() => void handleGenerateAllAudio()}
            className="min-h-11 px-4 text-xs"
          >
            {generatingAll ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Volume2 className="size-3.5" aria-hidden />
            )}
            {generatingAll ? ed.generatingAudio : ed.generateAllAudio}
          </Button>
        </div>
        {fieldErrors.drills ? (
          <p className="text-xs text-bad">{fieldErrors.drills}</p>
        ) : null}

        <div className="flex flex-col gap-3">
          {drills.map((drill, idx) => (
            <div
              key={drill.id}
              className="flex flex-col gap-2.5 rounded-2xl border border-ink/10 bg-mist/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`drill-${idx}-text`}
                  className="text-xs font-semibold text-ink"
                >
                  {ed.drillLabel(idx + 1)}
                </label>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    drill.audioPath
                      ? "bg-good/15 text-good"
                      : "bg-warn/15 text-warn"
                  }`}
                >
                  {drill.audioPath ? ed.audioReady : ed.audioMissing}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_10rem]">
                <input
                  id={`drill-${idx}-text`}
                  type="text"
                  lang="en"
                  required
                  placeholder="He works on Tuesday."
                  value={drill.text}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDrills((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, text: value, audioPath: null } : item,
                      ),
                    );
                  }}
                  className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink"
                />
                <input
                  aria-label={`${ed.targetWordLabel} ${idx + 1}`}
                  type="text"
                  lang="en"
                  placeholder={ed.targetWordLabel}
                  value={drill.targetWord ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDrills((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, targetWord: value } : item,
                      ),
                    );
                  }}
                  className="min-h-11 rounded-2xl border border-ink/15 bg-white px-3.5 py-2 text-sm text-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!ttsAvailability.available || busySlot !== null || generatingAll}
                  onClick={() => void handleGenerateDrillAudio(idx)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-4 text-xs font-semibold text-ink hover:bg-mist disabled:opacity-50"
                >
                  {busySlot === `d${idx + 1}` ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : null}
                  {ed.generateAudio}
                </button>
                {drill.audioPath ? (
                  <button
                    type="button"
                    onClick={() => playAudio(drill.audioPath)}
                    aria-label={`${ed.playAudio} ${ed.drillLabel(idx + 1)}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-good/15 px-4 text-xs font-semibold text-good hover:bg-good/25"
                  >
                    <Volume2 className="size-3.5" aria-hidden />
                    {ed.playAudio}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Thanh nút hành động */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            tone="blue"
            disabled={saving}
            className="min-h-11 px-6 text-sm"
          >
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {saving ? ed.saving : isNew ? ed.saveNew : ed.saveChanges}
          </Button>

          {rule ? (
            <Button
              tone="outlineInk"
              disabled={togglingStatus || saving}
              onClick={() => void handleToggleStatus()}
              className="min-h-11 px-5 text-sm"
            >
              {togglingStatus ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : null}
              {rule.status === "approved" ? ed.unapprove : ed.approve}
            </Button>
          ) : null}
        </div>

        {rule ? (
          confirmingDelete ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-bad/30 bg-bad/5 px-3 py-2">
              <span className="text-xs font-semibold text-ink">
                {ed.confirmDeleteTitle}
              </span>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-11 items-center rounded-full bg-bad px-4 text-xs font-semibold text-white"
              >
                {ed.confirmDelete}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="inline-flex min-h-11 items-center rounded-full border border-ink/15 bg-white px-4 text-xs font-semibold text-ink"
              >
                {ed.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-bad hover:bg-bad/10"
            >
              <Trash2 className="size-4" aria-hidden />
              {ed.deleteRule}
            </button>
          )
        ) : null}
      </div>
    </form>
  );
}
