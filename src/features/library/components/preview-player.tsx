"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, Pause, Play } from "lucide-react";
import { libraryCopy } from "@/content/library";
import { formatDuration } from "../filters";
import { previewLimitSeconds, shouldStopPreview } from "../preview";

export function PreviewPlayer({ src, previewMs }: { src: string; previewMs: number }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<"idle" | "playing" | "error">("idle");
  const [time, setTime] = useState(0);
  const limit = previewLimitSeconds(previewMs);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const reset = () => {
      audio.pause();
      audio.currentTime = 0;
      setTime(0);
      setState("idle");
    };
    const update = () => {
      if (shouldStopPreview(audio.currentTime, limit)) reset();
      else setTime(Math.min(audio.currentTime, limit));
    };
    const error = () => { audio.pause(); setState("error"); };
    audio.addEventListener("timeupdate", update);
    audio.addEventListener("ended", reset);
    audio.addEventListener("error", error);
    return () => {
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("ended", reset);
      audio.removeEventListener("error", error);
      audio.pause();
    };
  }, [limit, src]);
  async function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (state === "playing") { audio.pause(); setState("idle"); return; }
    // Sau lỗi tải, phần tử audio giữ trạng thái lỗi: tải lại nguồn để lần bấm sau thử lại được.
    if (state === "error" || audio.error) { audio.load(); setState("idle"); }
    if (audio.currentTime >= limit) { audio.currentTime = 0; setTime(0); }
    try { await audio.play(); setState("playing"); }
    catch { setState("error"); }
  }
  const playing = state === "playing";
  const Icon = playing ? Pause : Play;
  return <section className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-6">
    <h2 className="font-display text-xl font-bold text-ink">{libraryCopy.preview}</h2>
    <audio ref={audioRef} preload="none" src={src} hidden />
    <div className="flex items-center gap-3">
      <button type="button" aria-label={playing ? libraryCopy.previewPause : libraryCopy.previewPlay} onClick={toggle}
        className="flex size-13 shrink-0 items-center justify-center rounded-full bg-azure text-white hover:bg-azure-deep active:scale-95 motion-reduce:transform-none">
        <Icon className="size-6" aria-hidden />
      </button>
      <span className="text-base font-semibold text-ink">{libraryCopy.previewPlay}</span>
      <span className="ml-auto text-sm tabular-nums text-ink-soft">{formatDuration(time * 1000)} / {formatDuration(limit * 1000)}</span>
    </div>
    <div role="progressbar" aria-label={libraryCopy.previewProgress} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.round(time)} className="h-2 overflow-hidden rounded-full bg-white">
      <div className="h-full rounded-full bg-azure" style={{ width: `${limit > 0 ? time / limit * 100 : 0}%` }} />
    </div>
    {state === "error" ? <p role="alert" className="flex items-start gap-2 text-sm text-bad"><CircleAlert className="size-4 shrink-0" aria-hidden />{libraryCopy.previewError}</p> : null}
  </section>;
}
