import { encodeWav16kMono, TARGET_WAV_SAMPLE_RATE } from "@/lib/scoring/wav";
import { VOICE_CONSTRAINTS } from "./mic-check";
import { createVadTracker, trimSilence, type VadStopReason } from "./vad";

export interface VadRecordResult {
  wavBytes: Uint8Array;
  blob: Blob;
  durationMs: number;
  hadSpeech: boolean;
  stopReason: "manual" | "silence" | "max_duration" | "no_speech";
}

export interface VadRecorderStartOptions {
  sentenceDurationMs: number;
  autoStop: boolean;
  initialNoiseRms?: number;
  onLevel?: (level: number) => void;
  onAutoStop?: (result: VadRecordResult) => void;
}

export interface VadRecorder {
  start(opts: VadRecorderStartOptions): Promise<void>;
  stop(): Promise<VadRecordResult>;
  cancel(): void;
  setAutoStop(enabled: boolean): void;
  isRecording(): boolean;
}

const WORKLET_CODE = `
class NoidiVadPcmProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor("noidi-vad-pcm-processor", NoidiVadPcmProcessor);
`;

function concatFloat32(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/**
 * Bộ ghi âm PCM kèm VAD thời gian thực + cắt khoảng lặng hai đầu (`trimSilence`).
 * Tự dừng sau 0.8 s im lặng hoặc 2× thời lượng câu khi `autoStop` bật;
 * giải phóng sạch MediaStream & AudioContext khi dừng hoặc hủy.
 */
export function createVadRecorder(): VadRecorder {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let silentGain: GainNode | null = null;
  let workletUrl: string | null = null;

  let chunks: Float32Array[] = [];
  let recording = false;
  let autoStopEnabled = true;
  let tracker: ReturnType<typeof createVadTracker> | null = null;
  let onLevelCb: ((level: number) => void) | undefined;
  let onAutoStopCb: ((result: VadRecordResult) => void) | undefined;

  function cleanup(): void {
    recording = false;
    tracker = null;
    onLevelCb = undefined;
    onAutoStopCb = undefined;

    try {
      workletNode?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      scriptNode?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      sourceNode?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      silentGain?.disconnect();
    } catch {
      /* ignore */
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    if (audioCtx && audioCtx.state !== "closed") {
      void audioCtx.close().catch(() => undefined);
    }
    if (workletUrl) {
      URL.revokeObjectURL(workletUrl);
    }

    stream = null;
    audioCtx = null;
    sourceNode = null;
    workletNode = null;
    scriptNode = null;
    silentGain = null;
    workletUrl = null;
  }

  function finalize(stopReason: VadRecordResult["stopReason"]): VadRecordResult {
    const sampleRate = audioCtx?.sampleRate ?? TARGET_WAV_SAMPLE_RATE;
    const collected = chunks;
    chunks = [];
    cleanup();

    const samples = concatFloat32(collected);
    const trimmedResult = trimSilence(samples, sampleRate);

    if (!trimmedResult.hadSpeech || trimmedResult.trimmed.length === 0) {
      return {
        wavBytes: new Uint8Array(0),
        blob: new Blob([], { type: "audio/wav" }),
        durationMs: 0,
        hadSpeech: false,
        stopReason: stopReason === "manual" ? "no_speech" : stopReason,
      };
    }

    const wavBytes = encodeWav16kMono(trimmedResult.trimmed, sampleRate);
    const dataBytes = Math.max(0, wavBytes.byteLength - 44);
    const durationMs = Math.round((dataBytes / (TARGET_WAV_SAMPLE_RATE * 2)) * 1000);
    const blob = new Blob([Uint8Array.from(wavBytes)], { type: "audio/wav" });

    return {
      wavBytes,
      blob,
      durationMs,
      hadSpeech: true,
      stopReason,
    };
  }

  function handleChunk(frame: Float32Array): void {
    if (!recording) return;
    chunks.push(frame);
    if (!tracker) return;

    const step = tracker.push(frame);
    onLevelCb?.(step.level);

    if (autoStopEnabled && step.stopReason !== null) {
      const reason: Exclude<VadStopReason, null> = step.stopReason;
      const cb = onAutoStopCb;
      const result = finalize(reason);
      cb?.(result);
    }
  }

  return {
    isRecording() {
      return recording;
    },

    setAutoStop(enabled: boolean) {
      autoStopEnabled = enabled;
    },

    async start(opts: VadRecorderStartOptions): Promise<void> {
      if (recording) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Trình duyệt không hỗ trợ ghi âm từ micro.");
      }

      chunks = [];
      autoStopEnabled = opts.autoStop;
      onLevelCb = opts.onLevel;
      onAutoStopCb = opts.onAutoStop;

      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        try {
          audioCtx = new AudioContextCtor({ sampleRate: TARGET_WAV_SAMPLE_RATE });
        } catch {
          audioCtx = new AudioContextCtor();
        }
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }

        tracker = createVadTracker({
          sampleRate: audioCtx.sampleRate,
          sentenceDurationMs: opts.sentenceDurationMs,
          initialNoiseRms: opts.initialNoiseRms,
        });

        sourceNode = audioCtx.createMediaStreamSource(stream);
        silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(audioCtx.destination);

        let attachedWorklet = false;
        if (audioCtx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
          try {
            workletUrl = URL.createObjectURL(
              new Blob([WORKLET_CODE], { type: "application/javascript" }),
            );
            await audioCtx.audioWorklet.addModule(workletUrl);
            workletNode = new AudioWorkletNode(audioCtx, "noidi-vad-pcm-processor");
            workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
              if (event.data instanceof Float32Array) {
                handleChunk(event.data);
              }
            };
            sourceNode.connect(workletNode);
            workletNode.connect(silentGain);
            attachedWorklet = true;
          } catch {
            if (workletUrl) {
              URL.revokeObjectURL(workletUrl);
              workletUrl = null;
            }
          }
        }

        if (!attachedWorklet) {
          scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
          scriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
            const input = event.inputBuffer.getChannelData(0);
            handleChunk(new Float32Array(input));
          };
          sourceNode.connect(scriptNode);
          scriptNode.connect(silentGain);
        }

        recording = true;
      } catch (err) {
        cleanup();
        throw err;
      }
    },

    async stop(): Promise<VadRecordResult> {
      if (!recording) {
        return {
          wavBytes: new Uint8Array(0),
          blob: new Blob([], { type: "audio/wav" }),
          durationMs: 0,
          hadSpeech: false,
          stopReason: "no_speech",
        };
      }
      return finalize("manual");
    },

    cancel(): void {
      chunks = [];
      cleanup();
    },
  };
}
