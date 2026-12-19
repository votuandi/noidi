import { VOICE_CONSTRAINTS } from "../shadowing/mic-check";
import { encodeWav16kMono, TARGET_WAV_SAMPLE_RATE } from "../../lib/scoring/wav";

export interface RecordedWav {
  wavBytes: Uint8Array;
  blob: Blob;
  durationMs: number;
}

export interface WavRecorder {
  start(): Promise<void>;
  stop(): Promise<RecordedWav>;
  cancel(): void;
  isRecording(): boolean;
}

const WORKLET_CODE = `
class NoidiPcmProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(new Float32Array(input[0]));
    }
    return true;
  }
}
registerProcessor("noidi-pcm-processor", NoidiPcmProcessor);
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
 * Ghi âm trực tiếp từ micro ra WAV 16 kHz mono 16-bit PCM.
 * Ưu tiên AudioWorkletNode (nạp từ Blob URL inline), tự fallback sang ScriptProcessorNode.
 */
export function createWavRecorder(): WavRecorder {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let silentGain: GainNode | null = null;
  let workletUrl: string | null = null;
  let chunks: Float32Array[] = [];
  let recording = false;

  function cleanup(): void {
    recording = false;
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

  return {
    isRecording() {
      return recording;
    },

    async start(): Promise<void> {
      if (recording) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Trình duyệt không hỗ trợ ghi âm từ micro.");
      }

      chunks = [];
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
            workletNode = new AudioWorkletNode(audioCtx, "noidi-pcm-processor");
            workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
              if (event.data instanceof Float32Array) {
                chunks.push(event.data);
              }
            };
            sourceNode.connect(workletNode);
            workletNode.connect(silentGain);
            attachedWorklet = true;
          } catch {
            // Fallback sang ScriptProcessorNode nếu AudioWorklet không nạp được (CSP/trình duyệt cũ)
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
            chunks.push(new Float32Array(input));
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

    async stop(): Promise<RecordedWav> {
      const sampleRate = audioCtx?.sampleRate ?? TARGET_WAV_SAMPLE_RATE;
      const collected = chunks;
      chunks = [];
      cleanup();

      const samples = concatFloat32(collected);
      const wavBytes = encodeWav16kMono(samples, sampleRate);
      const dataBytes = Math.max(0, wavBytes.byteLength - 44);
      const durationMs = Math.round((dataBytes / (TARGET_WAV_SAMPLE_RATE * 2)) * 1000);
      const blob = new Blob([Uint8Array.from(wavBytes)], { type: "audio/wav" });

      return { wavBytes, blob, durationMs };
    },

    cancel(): void {
      chunks = [];
      cleanup();
    },
  };
}
