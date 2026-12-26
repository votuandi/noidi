"use client";

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../../components/ui/button";
import { vocabNotebookCopy as copy } from "../../../content/vocab";
import type { LevelThreshold, ThresholdLevelKey } from "../../../lib/scoring/thresholds";
import { StateNotice } from "../../admin/components/state-notice";
import { PronunciationFeedback, type PronunciationFeedbackProps } from "../../scoring/components/pronunciation-feedback";
import { createWavRecorder, type WavRecorder } from "../../scoring/recorder";

type Props = {
  sentence: string;
  learnerLevel: ThresholdLevelKey;
  speechThreshold: LevelThreshold;
  referenceAudioUrl: string | null;
};

async function assess(blob: Blob, sentence: string, level: ThresholdLevelKey, signal: AbortSignal) {
  const auth = await fetch("/api/speech-token", { method: "POST", signal });
  if (!auth.ok) throw Error();
  const { token } = await auth.json();
  if (!token) throw Error();
  const body = new FormData();
  body.set("audio", blob, "sentence.wav");
  body.set("referenceText", sentence);
  body.set("mode", "repeat");
  body.set("persist", "0");
  body.set("purpose", "sentence");
  body.set("level", level);
  body.set("locale", "en-US");
  const response = await fetch("/api/speech-assess", {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body, signal,
  });
  if (!response.ok) throw Error();
  const { result } = await response.json();
  if (!result) throw Error();
  return result as PronunciationFeedbackProps["result"];
}

export function VocabSpeakPractice(props: Props) {
  return <Practice key={props.sentence} {...props} />;
}

function Practice({ sentence, learnerLevel, speechThreshold, referenceAudioUrl }: Props) {
  const [phase, setPhase] = useState<"closed" | "ready" | "busy" | "recording" | "error">("closed");
  const [feedback, setFeedback] = useState<{ result: PronunciationFeedbackProps["result"]; url: string } | null>(null);
  const recorder = useRef<WavRecorder | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => {
    controller.current?.abort();
    recorder.current?.cancel();
  }, []);
  useEffect(() => () => {
    if (feedback) URL.revokeObjectURL(feedback.url);
  }, [feedback]);

  async function toggleRecording() {
    setPhase("busy");
    setFeedback(null);
    const operation = new AbortController();
    controller.current = operation;
    try {
      if (phase === "recording" && recorder.current) {
        const { blob } = await recorder.current.stop();
        const result = await assess(blob, sentence, learnerLevel, operation.signal);
        if (operation.signal.aborted) return;
        setFeedback({ result, url: URL.createObjectURL(blob) });
        setPhase("ready");
      } else {
        const mic = createWavRecorder();
        recorder.current = mic;
        await mic.start();
        if (operation.signal.aborted) return mic.cancel();
        setPhase("recording");
      }
    } catch {
      recorder.current?.cancel();
      if (!operation.signal.aborted) setPhase("error");
    }
  }

  if (phase === "closed") return (
    <button className="inline-flex min-h-11 items-center gap-3 rounded-full bg-mist px-5 font-semibold"
      onClick={() => setPhase("ready")}><Mic aria-hidden className="size-5" />{copy.speak}</button>
  );
  if (phase === "error") return (
    <StateNotice tone="error" action={<Button onClick={toggleRecording}>{copy.retry}</Button>}>
      {copy.speechError}
    </StateNotice>
  );
  return (
    <div className="space-y-4">
      <Button tone="blue" disabled={phase === "busy"} onClick={toggleRecording}>
        {phase === "recording" ? <><Square aria-hidden className="size-4 animate-ring motion-reduce:animate-none" />{copy.assess}</>
          : phase === "busy" ? copy.waiting : copy.record}
      </Button>
      {feedback && <PronunciationFeedback result={feedback.result} threshold={speechThreshold}
        levelKey={learnerLevel} userAudioUrl={feedback.url} referenceAudioUrl={referenceAudioUrl} />}
    </div>
  );
}
