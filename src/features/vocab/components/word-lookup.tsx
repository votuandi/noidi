"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Bookmark, BookmarkCheck, CircleAlert, Volume2, X } from "lucide-react";
import { playerCopy as copy } from "@/content/player";
import { Captions, type CaptionRangeSelection } from "@/features/player/components/captions";
import { usePlayer } from "@/features/player/components/player-context";
import { track } from "@/lib/analytics/track";
import type { VocabCard } from "../cards";
import { normalizeTermKey, type MeaningSource } from "../lookup";

type LookupData = {
  term: string;
  termKey: string;
  ipa: string;
  meaningVi: string;
  meaningSource: MeaningSource;
  saved: boolean;
  wordStartMs: number;
  wordEndMs: number;
  sentenceStartMs: number;
  sentenceEndMs: number;
  contextText: string;
};

type FetchResultState =
  | { key: string; status: "ready"; data: LookupData }
  | { key: string; status: "error"; message: string; retryable: boolean };

function makeRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isTermSaved(savedTerms: ReadonlySet<string>, term: string, termKey: string): boolean {
  if (savedTerms.has(term) || savedTerms.has(termKey)) return true;
  for (const item of savedTerms) {
    if (normalizeTermKey(item) === termKey) return true;
  }
  return false;
}

export function WordLookupCard({
  slug,
  version,
  mode,
  approvedVocab,
  savedTerms,
  onSavedChange,
  selection,
  onClose,
}: {
  slug: string;
  version: number | null;
  mode: "learner" | "preview";
  approvedVocab: VocabCard[];
  savedTerms: ReadonlySet<string>;
  onSavedChange: (term: string, saved: boolean) => void;
  selection: CaptionRangeSelection | null;
  onClose: () => void;
}) {
  const player = usePlayer();
  const reduced = useReducedMotion();

  const [fetchState, setFetchState] = useState<FetchResultState | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveErrorKey, setSaveErrorKey] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const requestIdRef = useRef<{ key: string; id: string } | null>(null);
  const onSavedChangeRef = useRef(onSavedChange);
  const onCloseRef = useRef(onClose);
  const playerRef = useRef(player);

  useEffect(() => {
    onSavedChangeRef.current = onSavedChange;
    onCloseRef.current = onClose;
    playerRef.current = player;
  });

  const segment = selection ? player.segments[selection.segment] : undefined;
  const baseSelectionKey = selection && segment
    ? `${segment.id}:${selection.fromWord}:${selection.toWord}`
    : null;
  const selectionKey = baseSelectionKey ? `${baseSelectionKey}:${retryTick}` : null;

  const previewTerm = useMemo(() => {
    if (!selection || !segment) return "";
    return segment.words
      .slice(selection.fromWord, selection.toWord + 1)
      .map((w) => w.t)
      .join(" ");
  }, [selection, segment]);

  const previewResult = useMemo<FetchResultState | null>(() => {
    if (!selection || !segment || !selectionKey || (mode !== "preview" && version !== null)) {
      return null;
    }
    const termKey = normalizeTermKey(previewTerm);
    const wordStartMs = segment.words[selection.fromWord]?.s ?? segment.startMs;
    const rawWordEndMs = segment.words[selection.toWord]?.e ?? segment.endMs;
    const wordEndMs = rawWordEndMs > wordStartMs ? rawWordEndMs : segment.endMs;
    const candidates = approvedVocab.filter(
      (c) => c.segmentId === segment.id && normalizeTermKey(c.term) === termKey,
    );
    let card = candidates[0] ?? null;
    for (const c of candidates.slice(1)) {
      const bestDist = Math.abs((card.startMs ?? wordStartMs) - wordStartMs);
      const curDist = Math.abs((c.startMs ?? wordStartMs) - wordStartMs);
      if (curDist < bestDist) card = c;
    }
    if (card) {
      return {
        key: selectionKey,
        status: "ready",
        data: {
          term: card.term,
          termKey,
          ipa: card.ipa,
          meaningVi: card.vi,
          meaningSource: "approved",
          saved: false,
          wordStartMs,
          wordEndMs,
          sentenceStartMs: segment.startMs,
          sentenceEndMs: segment.endMs,
          contextText: segment.text,
        },
      };
    }
    return {
      key: selectionKey,
      status: "error",
      message: copy.lookup.previewMissing,
      retryable: false,
    };
  }, [selection, segment, selectionKey, mode, version, previewTerm, approvedVocab]);

  // Hủy fetch khi unmount, không tự phát audio.
  useEffect(() => {
    return () => {
      seqRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // Đóng thẻ khi tắt phụ đề (không tự phát audio).
  useEffect(() => {
    if (player.captionMode === "off" && selection) {
      seqRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      onCloseRef.current();
    }
  }, [player.captionMode, selection]);

  // Tạm dừng audio ngay khi mở/đổi lựa chọn và gọi API tra nghĩa ở chế độ learner.
  useEffect(() => {
    if (!selection || !segment || !selectionKey || !baseSelectionKey) {
      seqRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      requestIdRef.current = null;
      return;
    }

    playerRef.current.pause();

    if (mode === "preview" || version === null) {
      return;
    }

    if (!requestIdRef.current || requestIdRef.current.key !== baseSelectionKey) {
      requestIdRef.current = { key: baseSelectionKey, id: makeRequestId() };
    }
    const requestId = requestIdRef.current.id;

    seqRef.current += 1;
    const seq = seqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    void (async () => {
      try {
        const res = await fetch("/api/vocab/lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug,
            version,
            segmentId: segment.id,
            fromWord: selection.fromWord,
            toWord: selection.toWord,
            requestId,
          }),
          signal: controller.signal,
        });
        if (seqRef.current !== seq || controller.signal.aborted) return;

        if (res.status === 429) {
          setFetchState({ key: selectionKey, status: "error", message: copy.lookup.rateLimited, retryable: true });
          return;
        }
        if (!res.ok) {
          setFetchState({ key: selectionKey, status: "error", message: copy.lookup.error, retryable: true });
          return;
        }
        const data = (await res.json()) as LookupData;
        if (seqRef.current !== seq || controller.signal.aborted) return;
        setFetchState({ key: selectionKey, status: "ready", data });
        onSavedChangeRef.current(data.term, data.saved);
      } catch {
        if (seqRef.current !== seq || controller.signal.aborted) return;
        setFetchState({ key: selectionKey, status: "error", message: copy.lookup.error, retryable: true });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [selection, segment, selectionKey, baseSelectionKey, slug, version, mode]);

  const activeResult: FetchResultState | null =
    previewResult ?? (fetchState && fetchState.key === selectionKey ? fetchState : null);

  const handleClose = useCallback(() => {
    if (!selection) return;
    seqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    const anchor = selection.anchor;
    const sentenceStartMs =
      activeResult?.status === "ready"
        ? activeResult.data.sentenceStartMs
        : (playerRef.current.segments[selection.segment]?.startMs ?? 0);
    onCloseRef.current();
    anchor?.focus();
    playerRef.current.seek(sentenceStartMs);
    playerRef.current.play();
  }, [selection, activeResult]);

  // Escape đóng thẻ và trả focus về nút từ đã chọn.
  useEffect(() => {
    if (!selection) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selection, handleClose]);

  if (!selection || !segment || !selectionKey) return null;

  const currentSaved =
    activeResult?.status === "ready"
      ? isTermSaved(savedTerms, activeResult.data.term, activeResult.data.termKey)
      : false;
  const saveError = saveErrorKey === selectionKey;

  async function handleToggleSave() {
    if (!selection || !segment || activeResult?.status !== "ready" || mode === "preview" || version === null || saving) {
      return;
    }

    const nextSaved = !currentSaved;
    setSaving(true);
    setSaveErrorKey(null);
    try {
      const res = await fetch("/api/vocab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          version,
          segmentId: segment.id,
          fromWord: selection.fromWord,
          toWord: selection.toWord,
          saved: nextSaved,
        }),
      });
      if (!res.ok) throw new Error("save failed");
      onSavedChange(activeResult.data.term, nextSaved);
      if (nextSaved) {
        track("vocab_saved", { lesson_slug: slug, lesson_version: version, source: "tap" });
      }
    } catch {
      setSaveErrorKey(selectionKey);
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-label={copy.lookup.dialogLabel}
      data-lookup-dialog="true"
      initial={{ opacity: 0, y: reduced ? 0 : 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.15 } : { type: "spring", bounce: 0, duration: 0.25 }}
      className="flex w-full flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4 shadow-lg sm:p-5"
    >
      {!activeResult ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <p lang="en" className="font-display text-xl font-bold text-ink">
              {previewTerm}
            </p>
            <button
              type="button"
              aria-label={copy.lookup.close}
              onClick={handleClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-mist"
            >
              <X className="size-5" />
            </button>
          </div>
          <p role="status" className="text-sm text-ink-soft">
            {copy.lookup.loading}
          </p>
          <div className="flex flex-col gap-2" aria-hidden="true">
            <div className="h-4 w-2/5 animate-pulse rounded-lg bg-mist motion-reduce:animate-none" />
            <div className="h-4 w-4/5 animate-pulse rounded-lg bg-mist motion-reduce:animate-none" />
          </div>
        </>
      ) : null}

      {activeResult?.status === "ready" ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p lang="en" className="font-display text-xl font-bold text-ink">
                {activeResult.data.term}
              </p>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  activeResult.data.meaningSource === "approved"
                    ? "bg-good/15 text-good"
                    : "bg-sun/60 text-ink"
                }`}
              >
                {activeResult.data.meaningSource === "approved" ? copy.lookup.approved : copy.lookup.auto}
              </span>
            </div>
            <button
              type="button"
              aria-label={copy.lookup.close}
              onClick={handleClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-mist"
            >
              <X className="size-5" />
            </button>
          </div>

          {activeResult.data.ipa || activeResult.data.meaningSource === "auto_ai" ? (
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
              {activeResult.data.ipa ? <span className="font-mono">{activeResult.data.ipa}</span> : null}
              {activeResult.data.ipa && activeResult.data.meaningSource === "auto_ai" ? <span aria-hidden>·</span> : null}
              {activeResult.data.meaningSource === "auto_ai" ? <span>{copy.lookup.aiContext}</span> : null}
            </p>
          ) : null}

          <p className="text-base leading-relaxed text-ink">{activeResult.data.meaningVi}</p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => player.playRange(activeResult.data.wordStartMs, activeResult.data.wordEndMs)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-mist px-4 text-sm font-semibold text-ink hover:bg-mist/80"
            >
              <Volume2 className="size-4" />
              {copy.lookup.listenWord}
            </button>
            {mode === "learner" && version !== null ? (
              <button
                type="button"
                disabled={saving}
                aria-pressed={currentSaved}
                onClick={() => {
                  void handleToggleSave();
                }}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-60 ${
                  currentSaved
                    ? "bg-good/15 text-good"
                    : "bg-azure text-white hover:bg-azure-deep"
                }`}
              >
                {currentSaved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                {saving ? copy.lookup.saving : currentSaved ? copy.lookup.saved : copy.lookup.save}
              </button>
            ) : (
              <span className="text-xs font-medium text-ink-soft">{copy.lookup.previewNote}</span>
            )}
          </div>

          {saveError ? (
            <p role="alert" className="text-sm text-bad">
              {copy.lookup.saveError}
            </p>
          ) : null}
        </>
      ) : null}

      {activeResult?.status === "error" ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <p lang="en" className="font-display text-xl font-bold text-ink">
              {previewTerm}
            </p>
            <button
              type="button"
              aria-label={copy.lookup.close}
              onClick={handleClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-mist"
            >
              <X className="size-5" />
            </button>
          </div>
          <div role="alert" className="flex items-center gap-2 text-sm text-bad">
            <CircleAlert className="size-4 shrink-0" />
            <p>{activeResult.message}</p>
          </div>
          {mode === "preview" ? (
            <p className="text-xs font-medium text-ink-soft">{copy.lookup.previewNote}</p>
          ) : null}
          {activeResult.retryable ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="inline-flex min-h-11 items-center rounded-full bg-mist px-4 text-sm font-semibold text-ink hover:bg-mist/80"
              >
                {copy.lookup.retry}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </motion.div>
  );
}

export function LookupCaptions({
  slug,
  version,
  mode,
  approvedVocab,
  savedTerms,
  onSavedChange,
}: {
  slug: string;
  version: number | null;
  mode: "learner" | "preview";
  approvedVocab: VocabCard[];
  savedTerms: ReadonlySet<string>;
  onSavedChange: (term: string, saved: boolean) => void;
}) {
  const [selection, setSelection] = useState<CaptionRangeSelection | null>(null);
  const handleClose = useCallback(() => setSelection(null), []);

  return (
    <>
      <Captions
        onSelectRange={setSelection}
        selectedRange={
          selection
            ? { segment: selection.segment, fromWord: selection.fromWord, toWord: selection.toWord }
            : null
        }
      />
      <WordLookupCard
        slug={slug}
        version={version}
        mode={mode}
        approvedVocab={approvedVocab}
        savedTerms={savedTerms}
        onSavedChange={onSavedChange}
        selection={selection}
        onClose={handleClose}
      />
    </>
  );
}
