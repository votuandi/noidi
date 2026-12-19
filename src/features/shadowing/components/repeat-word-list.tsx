import { AlertTriangle, Check, X } from "lucide-react";
import { shadowingCopy } from "../../../content/shadowing";
import type { WordScore } from "../../../lib/scoring/types";

const labels = shadowingCopy.repeat.wordLabels;

function classifyWord(word: WordScore): {
  tone: "good" | "warn" | "bad";
  badgeText: string | null;
  srLabel: string;
  strikethrough: boolean;
} {
  if (word.errorType === "omission") {
    return { tone: "bad", badgeText: labels.omission, srLabel: labels.omission, strikethrough: true };
  }
  if (word.errorType === "insertion") {
    return { tone: "bad", badgeText: labels.insertion, srLabel: labels.insertion, strikethrough: false };
  }
  if (word.errorType === "mispronunciation") {
    return {
      tone: "bad",
      badgeText: labels.mispronunciation,
      srLabel: labels.mispronunciation,
      strikethrough: false,
    };
  }
  const score = word.score ?? 0;
  if (score >= 80) {
    return { tone: "good", badgeText: null, srLabel: labels.good, strikethrough: false };
  }
  if (score >= 60) {
    return { tone: "warn", badgeText: null, srLabel: labels.warn, strikethrough: false };
  }
  return {
    tone: "bad",
    badgeText: labels.mispronunciation,
    srLabel: labels.mispronunciation,
    strikethrough: false,
  };
}

export function RepeatWordList({ words }: { words: WordScore[] }) {
  if (words.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2" aria-label="Chi tiết từng từ">
      {words.map((word, idx) => {
        const info = classifyWord(word);
        const colorClass =
          info.tone === "good"
            ? "bg-good/10 text-good"
            : info.tone === "warn"
              ? "bg-warn/10 text-warn"
              : "bg-bad/10 text-bad";

        return (
          <li
            key={`${word.index}-${idx}-${word.word}`}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${colorClass}`}
          >
            {info.tone === "good" ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : info.tone === "warn" ? (
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <X className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span lang="en" className={info.strikethrough ? "line-through" : undefined}>
              {word.word}
            </span>
            {info.badgeText ? (
              <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-xs font-semibold text-bad">
                {info.badgeText}
              </span>
            ) : (
              <span className="sr-only">({info.srLabel})</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
