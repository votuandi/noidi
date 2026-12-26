"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from "react";
import { Captions as CaptionsIcon, CaptionsOff, Link2, CircleAlert, Pause, Play, Repeat, Repeat1, SkipBack, SkipForward, Video, VideoOff } from "lucide-react";
import { playerCopy as copy } from "@/content/player";
import { formatDuration } from "@/features/library/filters";
import { keyAction, loopRange, nextSpeed, parseSpeed, pressAB, segmentIndexAt, SPEEDS, type Loop, type PlayerLesson, type Speed } from "../controls";

import { captionStorageKey, MARKS_STORAGE_KEY, nextCaptionMode, parseCaptionMode, type CaptionMode } from "../captions";
import { PlayerContext } from "./player-context";
import { ActivePlaybackTracker } from "../../habits/activity";
import { Captions } from "./captions";

export const HIDE_VIDEO_STORAGE_KEY = "noidi.player.hideVideo";
export function parseHideVideo(raw: string | null): boolean {
  return raw === "1";
}

export function LessonPlayer({ lesson, onActivePlaySeconds, initialMs = 0, onPosition, captionScope = "listen", defaultCaptionMode = "en", persistCaptions = true, showLoops = true, initialVideoHidden = false, onReachedEnd, onCaptionsChange, children }: {
  lesson: Pick<PlayerLesson, "audioUrl" | "videoUrl" | "durationMs" | "segments" | "annotated">;
  initialMs?: number;
  persistCaptions?: boolean; showLoops?: boolean; initialVideoHidden?: boolean; onReachedEnd?: () => void; onCaptionsChange?: (mode: CaptionMode) => void;
  captionScope?: string; defaultCaptionMode?: CaptionMode; children?: ReactNode;
  /** flush = true khi rời trang/ẩn tab/unmount: người nhận phải gửi ngay. */
  onActivePlaySeconds?: (seconds: number, flush: boolean) => void;
  onPosition?: (ms: number, flush: boolean) => void;
}) {
  const hasVideo = Boolean(lesson.videoUrl);
  const [captionMode, updateCaptionMode] = useState<CaptionMode>(defaultCaptionMode);
  const [marks, updateMarks] = useState(false);
  const [videoHidden, updateVideoHidden] = useState(initialVideoHidden);
  const stopAt = useRef<number | null>(null);
  const setCaptionMode = (mode: CaptionMode) => { updateCaptionMode(mode); onCaptionsChange?.(mode); try { if (persistCaptions) localStorage.setItem(captionStorageKey(captionScope), mode); } catch {} };
  const setMarks = (value: boolean) => { updateMarks(value); try { localStorage.setItem(MARKS_STORAGE_KEY, value ? "1" : "0"); } catch {} };
  const setVideoHidden = (value: boolean) => { updateVideoHidden(value); try { localStorage.setItem(HIDE_VIDEO_STORAGE_KEY, value ? "1" : "0"); } catch {} };
  useEffect(() => { try { const mode = persistCaptions ? parseCaptionMode(localStorage.getItem(captionStorageKey(captionScope)), defaultCaptionMode) : defaultCaptionMode; const value = localStorage.getItem(MARKS_STORAGE_KEY) === "1"; const hidden = parseHideVideo(localStorage.getItem(HIDE_VIDEO_STORAGE_KEY)); queueMicrotask(() => { updateCaptionMode(mode); updateMarks(value); updateVideoHidden(hidden); }); } catch {} }, [captionScope, defaultCaptionMode, persistCaptions]);
  const initialIndex = segmentIndexAt(lesson.segments, initialMs);
  const startMs = lesson.segments[initialIndex]?.startMs ?? 0;
  const media = useRef<HTMLMediaElement>(null);
  const section = useRef<HTMLElement>(null);
  const current = useRef(startMs);
  // Chỉ lưu khi người học đã phát hoặc tua: mở trang rồi đi ngay không tạo tiến độ.
  const touched = useRef(false);
  const frame = useRef(0);
  const [currentMs, setCurrentMs] = useState(startMs);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [loop, setLoop] = useState<Loop>({ kind: "none" });
  const index = segmentIndexAt(lesson.segments, currentMs);
  const notify = () => {
    const node = media.current;
    if (!node) return;
    current.current = node.currentTime * 1000;
    if (touched.current) onPosition?.(Math.round(current.current), false);
  };
  const initialize = () => {
    if (!media.current) return;
    // Sau "Thử lại" (load lại) giữ vị trí hiện tại, không về vị trí lúc mở trang.
    media.current.currentTime = current.current / 1000;
    media.current.playbackRate = speed;
    media.current.preservesPitch = true;
  };
  useEffect(() => {
    try {
      const stored = parseSpeed(localStorage.getItem("noidi.player.speed"));
      queueMicrotask(() => setSpeed(stored));
      if (media.current) media.current.playbackRate = stored;
    } catch { /* Storage có thể bị chặn. */ }
  }, []);
  useEffect(() => {
    const node = media.current;
    current.current = startMs;
    if (node) { node.currentTime = startMs / 1000; node.preservesPitch = true; }
  }, [startMs, lesson.audioUrl, lesson.videoUrl]);
  const changeSpeed = (value: Speed) => {
    setSpeed(value);
    if (media.current) media.current.playbackRate = value;
    try { localStorage.setItem("noidi.player.speed", String(value)); } catch { /* Storage có thể bị chặn. */ }
  };
  const seek = useCallback((ms: number) => {
    stopAt.current = null;
    const node = media.current;
    if (!node) return;
    const value = Math.max(0, Math.min(lesson.durationMs, ms));
    if (value >= lesson.durationMs - 500) onReachedEnd?.();
    node.currentTime = value / 1000;
    current.current = value;
    touched.current = true;
    setCurrentMs(value);
    const next = segmentIndexAt(lesson.segments, value);
    setLoop(previous => previous.kind === "ab" && (next < previous.a || next > previous.b) ? { kind: "none" } : previous);
    onPosition?.(Math.round(value), false);
  }, [lesson.durationMs, lesson.segments, onPosition, onReachedEnd]);
  const jump = (direction: number) => {
    stopAt.current = null;
    const ms = (media.current?.currentTime ?? 0) * 1000;
    const i = segmentIndexAt(lesson.segments, ms);
    const target = direction < 0 && ms - (lesson.segments[i]?.startMs ?? 0) > 1500 ? i : i + direction;
    if (target >= lesson.segments.length) return;
    const segment = lesson.segments[Math.max(0, target)];
    if (segment) seek(segment.startMs);
  };
  const play = useCallback(() => {
    void media.current?.play().catch((reason: unknown) => {
      if (!(reason instanceof Error && reason.name === "AbortError")) setError(true);
    });
  }, []);
  const pause = useCallback(() => {
    stopAt.current = null;
    media.current?.pause();
  }, []);
  const playSegment = useCallback((i: number) => { const segment = lesson.segments[i]; if (segment) { seek(segment.startMs); play(); } }, [lesson.segments, seek, play]);
  const playRange = useCallback((start: number, end: number) => { seek(start); stopAt.current = end; play(); }, [seek, play]);
  const ended = () => {
    onReachedEnd?.();
    if (stopAt.current !== null) { stopAt.current = null; setPlaying(false); notify(); return; }
    const range = loopRange(loop, lesson.segments, segmentIndexAt(lesson.segments, current.current));
    if (range && media.current) {
      media.current.currentTime = range.startMs / 1000;
      current.current = range.startMs;
      setCurrentMs(range.startMs);
      play();
    } else { setPlaying(false); notify(); }
  };
  const toggle = () => {
    stopAt.current = null;
    const node = media.current;
    if (!node) return;
    if (!node.paused) node.pause();
    else play();
  };
  const repeat = () => setLoop(previous => previous.kind === "sentence" ? { kind: "none" } : { kind: "sentence" });
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat) return;
    // Phím chỉ thuộc trình phát khi focus ở trong nó hoặc ở nền trang, không cướp Space/R/S của nút, link khác.
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("[data-lookup-dialog]")) return;
    if (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight") && target?.closest("[data-word-index]")) return;
    if (target && !section.current?.contains(target) && target.closest("a, button, summary, [role=button], [role=radio], [role=checkbox], [role=tab], [role=menuitem], [role=link], [tabindex]:not([tabindex='-1'])")) return;
    const action = keyAction({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, target: event.target instanceof HTMLElement ? event.target : null });
    if (!action) return;
    if (action === "repeat" && !showLoops) return;
    event.preventDefault();
    if (action === "toggle") toggle();
    else if (action === "prev") jump(-1);
    else if (action === "next") jump(1);
    else if (action === "repeat") repeat();
    else if (action === "captions") setCaptionMode(nextCaptionMode(captionMode));
    else changeSpeed(nextSpeed(speed));
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const tick = useEffectEvent(() => {
    const node = media.current;
    if (!node) return;
    const ms = node.currentTime * 1000;
    if (stopAt.current !== null && ms >= stopAt.current) { stopAt.current = null; node.pause(); current.current = ms; setCurrentMs(ms); return; }
    const range = loopRange(loop, lesson.segments, segmentIndexAt(lesson.segments, current.current));
    if (range && ms >= range.endMs) node.currentTime = range.startMs / 1000;
    current.current = node.currentTime * 1000;
    setCurrentMs(current.current);
  });
  useEffect(() => {
    // rAF dừng khi tab ẩn/khóa màn hình: timeupdate (~4 Hz) giữ lặp câu/A–B chạy tiếp.
    const node = media.current;
    if (!node) return;
    const onTime = () => { if (document.hidden) tick(); };
    node.addEventListener("timeupdate", onTime);
    return () => node.removeEventListener("timeupdate", onTime);
  }, [hasVideo]);
  const playback = useRef(new ActivePlaybackTracker());
  useEffect(() => {
    const node = media.current;
    if (!playing || !node || !onActivePlaySeconds) return;
    const tracker = playback.current;
    function flush() {
      const seconds = tracker.flush(performance.now());
      if (seconds) onActivePlaySeconds?.(seconds, true);
    }
    function sample() {
      if (!node || node.paused || node.ended || node.seeking || node.readyState < 3) return;
      const seconds = tracker.onPlayingTick(performance.now());
      if (seconds) onActivePlaySeconds?.(seconds, false);
    }
    const hidden = () => { if (document.hidden) flush(); };
    sample();
    const timer = setInterval(sample, 1000);
    const stops = ["pause", "ended", "waiting", "seeking"];
    for (const event of stops) node.addEventListener(event, flush);
    node.addEventListener("playing", sample);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearInterval(timer);
      for (const event of stops) node.removeEventListener(event, flush);
      node.removeEventListener("playing", sample);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
      flush();
    };
  }, [playing, onActivePlaySeconds, hasVideo]);
  const reportPosition = useEffectEvent(notify);
  const flushPosition = useEffectEvent(() => { if (touched.current) onPosition?.(Math.round(current.current), true); });
  useEffect(() => {
    const flush = () => flushPosition();
    const hidden = () => { if (document.visibilityState === "hidden") flushPosition(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    // Unmount = điều hướng trong app (link, Back phía client): không có pagehide nên lưu ở đây.
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); flushPosition(); };
  }, []);
  useEffect(() => {
    if (!playing) return;
    const update = () => { tick(); frame.current = requestAnimationFrame(update); };
    frame.current = requestAnimationFrame(update);
    const interval = setInterval(() => reportPosition(), 5000);
    return () => { cancelAnimationFrame(frame.current); clearInterval(interval); };
  }, [playing]);
  const blockSpace = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " ") event.preventDefault();
  }, []);
  const pill = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold";
  const minor = "flex size-12 items-center justify-center rounded-full bg-white text-ink transition-transform duration-100 hover:bg-white/70 active:scale-95 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:active:scale-100 motion-reduce:transform-none";
  const mediaHandlers = {
    onLoadedMetadata: initialize,
    onCanPlay: () => setReady(true),
    onPlay: () => { touched.current = true; setPlaying(true); setError(false); },
    onPause: () => { setPlaying(false); notify(); },
    onEnded: ended,
    onError: () => setError(true),
  };
  return <PlayerContext value={{ segments: lesson.segments, annotated: lesson.annotated, currentMs, index, playing, captionMode, setCaptionMode, marks, setMarks, seek, play, pause, playSegment, playRange }}><section ref={section} aria-label={copy.region} className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-6">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`${pill} bg-white text-ink`} onKeyDown={blockSpace} onClick={() => setCaptionMode(nextCaptionMode(captionMode))}>{captionMode === "off" ? <CaptionsOff className="size-4" /> : <CaptionsIcon className="size-4" />}{copy.captions[captionMode]}</button>
      {captionMode !== "off" ? lesson.annotated ? <button type="button" aria-pressed={marks} className={`${pill} ${marks ? "bg-ink text-white" : "bg-white text-ink"}`} onKeyDown={blockSpace} onClick={() => setMarks(!marks)}><Link2 className="size-4" />{copy.marks}</button> : <span className="text-sm text-ink-soft">{copy.noMarks}</span> : null}
      {hasVideo ? <button type="button" aria-pressed={videoHidden} className={`${pill} ${videoHidden ? "bg-ink text-white" : "bg-white text-ink"}`} onKeyDown={blockSpace} onClick={() => setVideoHidden(!videoHidden)}>{videoHidden ? <Video className="size-4" /> : <VideoOff className="size-4" />}{videoHidden ? copy.showVideo : copy.hideVideo}</button> : null}
    </div>
    {captionMode !== "off" && marks ? <p className="text-sm text-ink-soft">{copy.legend}</p> : null}
    {hasVideo ? (
      <div className={videoHidden ? "h-0 w-0 overflow-hidden opacity-0 pointer-events-none" : "overflow-hidden rounded-2xl bg-ink"} aria-hidden={videoHidden || undefined}>
        <video
          ref={media as RefObject<HTMLVideoElement>}
          preload="auto"
          src={lesson.videoUrl!}
          playsInline
          disablePictureInPicture
          controlsList="nodownload nofullscreen"
          className="mx-auto aspect-video max-h-64 w-full object-contain sm:max-h-80"
          {...mediaHandlers}
        />
      </div>
    ) : null}
    {children ?? <Captions />}
    {!hasVideo ? <audio ref={media as RefObject<HTMLAudioElement>} preload="auto" src={lesson.audioUrl} {...mediaHandlers} /> : null}
    <div className="flex items-center justify-between gap-4 text-sm"><span className="font-semibold text-ink">{copy.sentence(index + 1, lesson.segments.length)} · {lesson.segments[index]?.speakerLabel}</span><span className="text-ink-soft tabular-nums">{formatDuration(currentMs)}/{formatDuration(lesson.durationMs)}</span></div>
    <input type="range" min={0} max={lesson.durationMs} step={100} value={currentMs} aria-label={copy.seek} aria-valuetext={copy.seekText(formatDuration(currentMs), formatDuration(lesson.durationMs))} onInput={event => seek(Number(event.currentTarget.value))} onChange={() => {}} className="min-h-11 w-full accent-azure" />
    <div className="flex items-center justify-center gap-6">
      <button type="button" aria-label={copy.prev} aria-disabled={index <= 0} className={minor} onKeyDown={blockSpace} onClick={() => { if (index > 0) jump(-1); }}><SkipBack className="size-5" /></button>
      <button type="button" aria-label={playing ? copy.pause : copy.play} className="flex size-16 items-center justify-center rounded-full bg-azure text-white transition-transform duration-100 hover:bg-azure-deep active:scale-95 motion-reduce:transform-none" onKeyDown={blockSpace} onClick={toggle}>{playing ? <Pause className="size-7" /> : <Play className="size-7" />}</button>
      <button type="button" aria-label={copy.next} aria-disabled={index >= lesson.segments.length - 1} className={minor} onKeyDown={blockSpace} onClick={() => { if (index < lesson.segments.length - 1) jump(1); }}><SkipForward className="size-5" /></button>
    </div>
    {!ready && !error ? <p role="status" className="text-sm text-ink-soft">{copy.loading}</p> : null}
    {error ? <div role="alert" className="flex items-center gap-2 text-sm text-bad"><CircleAlert className="size-4 shrink-0" /><p>{copy.error}</p><button type="button" onKeyDown={blockSpace} className="min-h-11 rounded-full bg-white px-4 font-semibold text-ink" onClick={() => { setError(false); setReady(false); media.current?.load(); }}>{copy.retry}</button></div> : null}
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      {showLoops ? <div className="flex gap-2"><button type="button" aria-pressed={loop.kind === "sentence"} className={`${pill} ${loop.kind === "sentence" ? "bg-ink text-white" : "bg-white text-ink"}`} onKeyDown={blockSpace} onClick={repeat}><Repeat1 className="size-4" />{copy.repeat}</button><button type="button" aria-label={copy.abLabel} aria-pressed={loop.kind === "pendingB" || loop.kind === "ab"} disabled={index < 0} className={`${pill} ${loop.kind === "pendingB" || loop.kind === "ab" ? "bg-ink text-white" : "bg-white text-ink"}`} onKeyDown={blockSpace} onClick={() => setLoop(previous => pressAB(previous, index))}><Repeat className="size-4" />{loop.kind === "pendingB" ? copy.abPickB : loop.kind === "ab" ? copy.abActive(loop.a + 1, loop.b + 1) : copy.ab}</button></div> : null}
      <div className="flex min-w-0 flex-col gap-2"><span className="text-sm font-semibold text-ink">{copy.speed}</span><div role="group" aria-label={copy.speed} className="flex gap-2 overflow-x-auto">{SPEEDS.map(value => <button type="button" aria-pressed={value === speed} key={value} className={`min-h-11 min-w-11 shrink-0 rounded-full px-3 text-sm font-semibold tabular-nums ${value === speed ? "bg-azure text-white" : "bg-white text-ink"}`} onKeyDown={blockSpace} onClick={() => changeSpeed(value)}>{value}×</button>)}</div></div>
    </div>
    <p className="hidden text-sm text-ink-soft lg:block">{copy.shortcuts}</p>
  </section></PlayerContext>;
}
