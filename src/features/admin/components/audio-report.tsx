import { CircleCheck, TriangleAlert } from "lucide-react";
import { adminCopy } from "@/content/admin";
import { formatClock, type AudioView } from "../audio-state";

const copy = adminCopy.audioTab;
const decimal = (n: number) => n.toFixed(1).replace(".", ",").replace("-", "−");

export function AudioReport({ audio }: { audio: AudioView }) {
  const items = [
    { label: copy.duration, value: `${decimal(audio.durationMs / 1000)}${adminCopy.scriptTab.seconds}`, code: "duration" },
    { label: copy.wpm + copy.wpmRange(audio.cefr, ...audio.wpmRange), value: `${audio.wpm}${adminCopy.scriptTab.wpmUnit}`, code: "wpm" },
    { label: copy.loudness, value: `${decimal(audio.lufs)} LUFS`, code: "lufs" },
    { label: copy.peak, value: `${decimal(audio.truePeak)} dBTP`, code: "peak" },
  ];
  return <section><h2 className="font-display text-2xl font-bold text-ink">{copy.report}</h2>
    <dl className="mt-4 grid gap-4 sm:grid-cols-2">{items.map((item) => <div key={item.code}><dt className="text-sm text-ink-soft">{item.label}</dt><dd className="font-display text-2xl font-bold text-ink">{item.value}{audio.warnings.some((w) => w.code === item.code) ? <span className="text-base text-warn">{copy.outside}</span> : null}</dd></div>)}
      {audio.video ? <>
        <div>
          <dt className="text-sm text-ink-soft">{copy.video}</dt>
          <dd className="font-display text-2xl font-bold text-ink">
            {audio.video.codec.toUpperCase() === "H264" ? "H.264" : audio.video.codec.toUpperCase()} · {audio.video.width}×{audio.video.height}
            {audio.video.height > 720 ? <span className="ml-2 text-base text-warn">{copy.videoTooTall}</span> : null}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-soft">{copy.avOffset}</dt>
          <dd className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold text-ink">
            <span className="tabular-nums">{audio.video.avOffsetMs} ms</span>
            {audio.video.avOffsetMs <= 40 ? (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-good">
                <CircleCheck aria-hidden className="size-4" />
                {copy.avSyncOk}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-warn">
                <TriangleAlert aria-hidden className="size-4" />
                {copy.avSyncWarn}
              </span>
            )}
          </dd>
        </div>
      </> : null}
      <div className="min-w-0 sm:col-span-2"><dt className="text-sm text-ink-soft">{copy.voices}</dt><dd className="break-words text-base text-ink">{Object.entries(audio.voices).map(([id, voice]) => `${id}: ${voice}`).join(adminCopy.separator)}</dd></div>
    </dl>
    {audio.warnings.length ? <ul className="mt-4 flex flex-col gap-2">{audio.warnings.map((w, i) => <li key={`${w.code}-${i}`} className="flex gap-2 text-base"><TriangleAlert aria-hidden className="size-5 shrink-0 text-warn" /><span>{copy.warning}{w.message}</span></li>)}</ul> : <p className="mt-4 flex gap-2 text-base"><CircleCheck aria-hidden className="size-5 text-good" />{copy.passed}</p>}
  </section>;
}

export function AudioTranscript({ audio, speakers }: { audio: AudioView; speakers: { id: string; name: string }[] }) {
  const names = Object.fromEntries(speakers.map((s) => [s.id, s.name]));
  return <ol className="flex flex-col gap-2">{audio.lines.map((line) => <li key={line.id} className="grid grid-cols-[auto_1fr] gap-x-3 text-base">
    <span className="font-mono text-sm text-ink-soft tabular-nums">{formatClock(line.startMs)}</span><div><span className="font-semibold">{names[line.speaker] ?? line.speaker}</span>{" "}<span lang="en">{line.text}</span></div>
  </li>)}</ol>;
}
