import { AudioLines, Bookmark, BookmarkCheck, Check, CircleAlert, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonBase, buttonTones } from "@/components/ui/button-tones";
import { vocabCopy as copy } from "@/content/vocab";
import type { PlayerSegment } from "@/features/player/controls";
import { cardHint, soundHints, termSpan, type VocabCard as Card } from "../cards";

type Props = {
  card: Card; segment: PlayerSegment | undefined; index: number; total: number;
  known: boolean; saved: boolean; saving: boolean; saveError: boolean;
  playing: string | null; audioError: boolean;
  onPlayWord(): void; onPlaySentence(): void; onToggleKnown(): void; onToggleSaved(): void;
};
export function VocabCard({ card, segment, index, total, known, saved, saving, saveError, playing, audioError, onPlayWord, onPlaySentence, onToggleKnown, onToggleSaved }: Props) {
  const words = segment?.words ?? [];
  const span = termSpan(card.term, words, card.startMs);
  const hints = soundHints(words), hint = cardHint(span, hints);
  const wordPlaying = playing === `word:${card.term}`, sentencePlaying = playing === `sentence:${card.segmentId}`;
  const WordIcon = wordPlaying ? Square : Volume2, SentenceIcon = sentencePlaying ? Square : AudioLines, SaveIcon = saved ? BookmarkCheck : Bookmark;
  const hasTiming = card.startMs !== null && card.endMs !== null;
  return <article className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow sm:p-6">
    <p className="text-sm font-semibold text-ink-soft" aria-live="polite">{copy.counter(index + 1, total)}</p>
    <p lang="en" className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{card.term}</p>
    <p className="text-lg text-ink-soft">/{card.ipa}/</p>
    {hint ? <p className="w-fit rounded-full bg-sun/60 px-3 py-1 text-sm font-semibold text-ink">{copy.soundsLike}: <span lang="en">{hint}</span></p> : null}
    <p className="text-lg text-ink">{card.vi}</p>
    {segment ? <div className="flex flex-col gap-2 rounded-2xl bg-mist p-4">
      <p lang="en" className="text-base leading-relaxed text-ink">{words.map((word, i) => {
        const content = <span className={word.weak ? "text-ink-soft" : undefined}>{word.t}{word.linkNext && i < words.length - 1 ? "‿" : ""}</span>;
        return <span key={i}>{span && i >= span.from && i <= span.to ? <mark className="rounded-md bg-sun/60 px-0.5 text-ink">{content}</mark> : content}{word.linkNext ? "" : " "}</span>;
      })}</p>
      {hints.filter(h => h.kind === "reduction").map(h => <p key={h.from} className="text-sm text-ink-soft">{copy.inSentence}: <span lang="en">{h.text} → {h.hint}</span></p>)}
      {segment.vi !== null ? <p className="text-sm text-ink-soft">{segment.vi}</p> : null}
    </div> : null}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Button tone="blue" className="px-3" onClick={onPlayWord} disabled={!hasTiming}><WordIcon className="size-5 shrink-0" aria-hidden />{wordPlaying ? copy.stop : copy.playWord}</Button>
      <Button tone="mist" className="px-3" onClick={onPlaySentence} disabled={!segment}><SentenceIcon className="size-5 shrink-0" aria-hidden />{sentencePlaying ? copy.stop : copy.playSentence}</Button>
    </div>
    {!hasTiming ? <p className="text-sm text-ink-soft">{copy.noTiming}</p> : null}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button type="button" aria-pressed={known} onClick={onToggleKnown} className={`${buttonBase} ${buttonTones[known ? "ink" : "outlineInk"]} px-3`}><Check className="size-5 shrink-0" aria-hidden />{copy.known}</button>
      <button type="button" aria-pressed={saved} aria-busy={saving} disabled={saving} onClick={onToggleSaved} className={`${buttonBase} ${buttonTones[saved ? "ink" : "outlineInk"]} px-3 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0`}><SaveIcon className="size-5 shrink-0" aria-hidden />{saved ? copy.saved : copy.save}</button>
    </div>
    {saveError ? <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-bad"><CircleAlert className="size-5 shrink-0" aria-hidden />{copy.saveError}</p> : null}
    {audioError ? <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-bad"><CircleAlert className="size-5 shrink-0" aria-hidden />{copy.audioError}</p> : null}
  </article>;
}
