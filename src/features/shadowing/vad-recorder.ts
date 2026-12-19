import { encodeWav16kMono, TARGET_WAV_SAMPLE_RATE } from "../../lib/scoring/wav";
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

function disposeMediaResources(
  localStream: MediaStream | null,
  localCtx: AudioContext | null,
  localWorkletUrl: string | null,
): void {
  if (localStream) {
    for (const track of localStream.getTracks()) {
      track.stop();
    }
  }
  if (localCtx && localCtx.state !== "closed") {
    void localCtx.close().catch(() => undefined);
  }
  if (localWorkletUrl) {
    URL.revokeObjectURL(localWorkletUrl);
  }
}

function emptyNoSpeechResult(stopReason: VadRecordResult["stopReason"]): VadRecordResult {
  return {
    wavBytes: new Uint8Array(0),
    blob: new Blob([], { type: "audio/wav" }),
    durationMs: 0,
    hadSpeech: false,
    stopReason: stopReason === "manual" ? "no_speech" : stopReason,
  };
}

/**
 * Bộ ghi âm PCM kèm VAD thời gian thực + cắt khoảng lặng hai đầu (`trimSilence`).
 * Tự dừng sau 0.8 s im lặng hoặc 2× thời lượng câu khi `autoStop` bật;
 * giải phóng sạch MediaStream & AudioContext khi dừng hoặc hủy (kể cả giữa lúc `start()`).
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
  let startGen = 0;
  let tracker: ReturnType<typeof createVadTracker> | null = null;
  let onLevelCb: ((level: number) => void) | undefined;
  let onAutoStopCb: ((result: VadRecordResult) => void) | undefined;

  function cleanup(): void {
    startGen++;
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
    disposeMediaResources(stream, audioCtx, workletUrl);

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
    const threshold = tracker?.getThreshold();
    const collected = chunks;
    chunks = [];
    cleanup();

    if (stopReason === "no_speech") {
      return emptyNoSpeechResult("no_speech");
    }

    const samples = concatFloat32(collected);
    const trimmedResult = trimSilence(samples, sampleRate, { threshold });

    if (!trimmedResult.hadSpeech || trimmedResult.trimmed.length === 0) {
      return emptyNoSpeechResult(stopReason);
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

      const gen = ++startGen;
      let localStream: MediaStream | null = null;
      let localCtx: AudioContext | null = null;
      let localWorkletUrl: string | null = null;

      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
        if (gen !== startGen) {
          disposeMediaResources(localStream, localCtx, localWorkletUrl);
          return;
        }

        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        try {
          localCtx = new AudioContextCtor({ sampleRate: TARGET_WAV_SAMPLE_RATE });
        } catch {
          localCtx = new AudioContextCtor();
        }
        if (localCtx.state === "suspended") {
          await localCtx.resume();
          if (gen !== startGen) {
            disposeMediaResources(localStream, localCtx, localWorkletUrl);
            return;
          }
        }

        const localSource = localCtx.createMediaStreamSource(localStream);
        const localSilentGain = localCtx.createGain();
        localSilentGain.gain.value = 0;
        localSilentGain.connect(localCtx.destination);

        let localWorkletNode: AudioWorkletNode | null = null;
        let localScriptNode: ScriptProcessorNode | null = null;

        if (localCtx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
          try {
            localWorkletUrl = URL.createObjectURL(
              new Blob([WORKLET_CODE], { type: "application/javascript" }),
            );
            await localCtx.audioWorklet.addModule(localWorkletUrl);
            if (gen !== startGen) {
              localSource.disconnect();
              localSilentGain.disconnect();
              disposeMediaResources(localStream, localCtx, localWorkletUrl);
              return;
            }
            localWorkletNode = new AudioWorkletNode(localCtx, "noidi-vad-pcm-processor");
            localWorkletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
              if (event.data instanceof Float32Array) {
                handleChunk(event.data);
              }
            };
            localSource.connect(localWorkletNode);
            localWorkletNode.connect(localSilentGain);
          } catch {
            if (localWorkletUrl) {
              URL.revokeObjectURL(localWorkletUrl);
              localWorkletUrl = null;
            }
            if (gen !== startGen) {
              localSource.disconnect();
              localSilentGain.disconnect();
              disposeMediaResources(localStream, localCtx, null);
              return;
            }
          }
        }

        if (!localWorkletNode) {
          localScriptNode = localCtx.createScriptProcessor(4096, 1, 1);
          localScriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
            const input = event.inputBuffer.getChannelData(0);
            handleChunk(new Float32Array(input));
          };
          localSource.connect(localScriptNode);
          localScriptNode.connect(localSilentGain);
        }

        if (gen !== startGen) {
          try {
            localWorkletNode?.disconnect();
            localScriptNode?.disconnect();
            localSource.disconnect();
            localSilentGain.disconnect();
          } catch {
            /* ignore */
          }
          disposeMediaResources(localStream, localCtx, localWorkletUrl);
          return;
        }

        chunks = [];
        autoStopEnabled = opts.autoStop;
        onLevelCb = opts.onLevel;
        onAutoStopCb = opts.onAutoStop;
        stream = localStream;
        audioCtx = localCtx;
        sourceNode = localSource;
        workletNode = localWorkletNode;
        scriptNode = localScriptNode;
        silentGain = localSilentGain;
        workletUrl = localWorkletUrl;
        tracker = createVadTracker({
          sampleRate: localCtx.sampleRate,
          sentenceDurationMs: opts.sentenceDurationMs,
          initialNoiseRms: opts.initialNoiseRms,
        });
        recording = true;
      } catch (err) {
        disposeMediaResources(localStream, localCtx, localWorkletUrl);
        if (gen === startGen) {
          cleanup();
        }
        throw err;
      }
    },

    async stop(): Promise<VadRecordResult> {
      if (!recording) {
        return emptyNoSpeechResult("no_speech");
      }
      return finalize("manual");
    },

    cancel(): void {
      chunks = [];
      cleanup();
    },
  };
}
