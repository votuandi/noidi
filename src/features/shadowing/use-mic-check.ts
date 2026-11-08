"use client";

import { useEffect, useRef, useState } from "react";
import { MIC_CHECK, VOICE_CONSTRAINTS, LOOPBACK_CONSTRAINTS, STORAGE_KEY, rmsDb, detectLoopback, summarize, deviceSnapshot, sameDevices, deviceChanged, changedDuringCheck, serializeCheck, parseCheck, micErrorKind, type MicCheckResult, type StoredCheck } from "./mic-check";

export type MicPhase = "idle" | "requesting" | "noise" | "voice" | "beep" | "done" | "stale" | "denied" | "no-device" | "unavailable" | "error";
export function useMicCheck(): { phase: MicPhase; result: MicCheckResult | null; level: number; start: () => void } {
  const [phase, setPhase] = useState<MicPhase>("idle");
  const [result, setResult] = useState<MicCheckResult | null>(null);
  const [level, setLevel] = useState(0);
  const runId = useRef(0);
  const running = useRef(false);
  const stored = useRef<StoredCheck | null>(null);
  const resources = useRef<{ stream?: MediaStream; ctx?: AudioContext; timer?: ReturnType<typeof setTimeout>; wake?: () => void; frames: number[] }>({ frames: [] });

  function cleanup() {
    const r = resources.current;
    r.stream?.getTracks().forEach(track => track.stop());
    r.stream = undefined;
    if (r.ctx && r.ctx.state !== "closed") void r.ctx.close().catch(() => {});
    r.ctx = undefined;
    clearTimeout(r.timer);
    r.wake?.();
    r.wake = undefined;
  }
  useEffect(() => {
    const media = navigator.mediaDevices;
    let active = true;
    const mountRun = runId.current;
    function invalidate() {
      stored.current = null;
      try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
      setResult(null);
      setPhase("stale");
    }
    async function restore() {
      if (!media?.getUserMedia) { if (active) setPhase("unavailable"); return; }
      let saved: StoredCheck | null = null;
      try { saved = parseCheck(sessionStorage.getItem(STORAGE_KEY)); } catch {}
      if (!saved) return;
      try {
        const current = deviceSnapshot(await media.enumerateDevices());
        if (!active || running.current || runId.current !== mountRun) return;
        if (!sameDevices(saved.devices, current)) { invalidate(); return; }
        stored.current = saved;
        setResult(saved.result);
        setPhase("done");
      } catch { /* A fresh check can still be started if enumeration fails. */ }
    }
    async function changed() {
      const saved = stored.current;
      const id = runId.current;
      if (running.current || !saved) return;
      try {
        const current = deviceSnapshot(await media.enumerateDevices());
        if (active && !running.current && id === runId.current && stored.current === saved && deviceChanged(saved.devices, current)) invalidate();
      } catch { /* Transient enumeration errors do not invalidate a result. */ }
    }
    void restore();
    media?.addEventListener("devicechange", changed);
    return () => {
      active = false;
      runId.current++;
      running.current = false;
      media?.removeEventListener("devicechange", changed);
      cleanup();
    };
  }, []);

  function start() {
    if (running.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") { setPhase("unavailable"); return; }
    running.current = true;
    const id = ++runId.current;
    stored.current = null;
    setResult(null);
    setLevel(0);
    try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
    const alive = () => id === runId.current;
    let ctx: AudioContext;
    try {
      document.querySelectorAll("audio").forEach(audio => audio.pause());
      ctx = new AudioContext();
      resources.current.ctx = ctx;
      void ctx.resume().catch(() => { if (alive()) { runId.current++; running.current = false; cleanup(); setPhase("error"); } });
      setPhase("requesting");
    } catch { running.current = false; cleanup(); setPhase("error"); return; }

    async function acquire(constraints: MediaTrackConstraints) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
      if (!alive()) { stream.getTracks().forEach(t => t.stop()); return null; }
      resources.current.stream = stream;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(analyser);
      return analyser;
    }
    async function measure(ms: number, read: () => number, meter: boolean) {
      resources.current.frames = [];
      const end = performance.now() + ms;
      while (alive() && performance.now() < end) {
        // Audio bài phát lại giữa lúc đo sẽ lọt vào micro: dừng lại mỗi khung.
        document.querySelectorAll("audio").forEach(audio => { if (!audio.paused) audio.pause(); });
        const db = read();
        resources.current.frames.push(db);
        if (meter) setLevel(Math.max(0, Math.min(100, Math.round((db + 70) / 70 * 100))));
        await new Promise<void>(resolve => {
          resources.current.wake = resolve;
          resources.current.timer = setTimeout(resolve, Math.min(MIC_CHECK.frameMs, Math.max(0, end - performance.now())));
        });
        resources.current.wake = undefined;
      }
      return [...resources.current.frames];
    }
    void (async () => {
      let requesting = true;
      try {
        const analyser = await acquire(VOICE_CONSTRAINTS);
        if (!analyser || !alive()) return;
        requesting = false;
        // Thiết bị lúc bắt đầu đo (đã có quyền nên có tên); cuối lượt khác đi thì kết quả không còn đúng.
        const before = deviceSnapshot(await navigator.mediaDevices.enumerateDevices());
        if (!alive()) return;
        const samples = new Float32Array(analyser.fftSize);
        const read = () => { analyser.getFloatTimeDomainData(samples); return rmsDb(samples); };
        setPhase("noise");
        const noiseFrames = await measure(MIC_CHECK.noiseMs, read, true);
        if (!alive()) return;
        setPhase("voice");
        const voiceFrames = await measure(MIC_CHECK.voiceMs, read, true);
        if (!alive()) return;
        resources.current.stream?.getTracks().forEach(t => t.stop());
        const loop = await acquire(LOOPBACK_CONSTRAINTS);
        if (!loop || !alive()) return;
        loop.smoothingTimeConstant = 0;
        setPhase("beep"); setLevel(0);
        const frequency = new Float32Array(loop.frequencyBinCount);
        const bin = Math.round(MIC_CHECK.beep.hz * loop.fftSize / ctx.sampleRate);
        const readBin = () => {
          loop.getFloatFrequencyData(frequency);
          return Math.max(MIC_CHECK.floorDb, ...frequency.slice(Math.max(0, bin - 1), bin + 2));
        };
        const baseline = await measure(MIC_CHECK.beep.baselineMs, readBin, false);
        if (!alive()) return;
        // iOS có thể tạm dừng AudioContext khi mở micro; bíp không phát mà vẫn kết luận "không nghe thấy" là sai.
        if (ctx.state !== "running") await ctx.resume().catch(() => {});
        if (!alive()) return;
        if (ctx.state !== "running") throw new Error("AudioContext not running");
        const beep = MIC_CHECK.beep;
        for (let i = 0; i < beep.pulses; i++) {
          const oscillator = ctx.createOscillator(), gain = ctx.createGain();
          const at = ctx.currentTime + i * (beep.pulseMs + beep.gapMs) / 1000;
          const end = at + beep.pulseMs / 1000;
          oscillator.type = "sine"; oscillator.frequency.value = beep.hz;
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(beep.gain, at + 0.01);
          gain.gain.setValueAtTime(beep.gain, end - 0.01);
          gain.gain.linearRampToValueAtTime(0, end);
          oscillator.connect(gain); gain.connect(ctx.destination);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          oscillator.start(at); oscillator.stop(end);
        }
        const window = await measure(beep.pulses * beep.pulseMs + (beep.pulses - 1) * beep.gapMs + beep.tailMs, readBin, false);
        if (!alive()) return;
        // Liệt kê khi micro còn mở: Safari ẩn tên thiết bị khi không còn thu âm.
        const devices = deviceSnapshot(await navigator.mediaDevices.enumerateDevices());
        if (!alive()) return;
        resources.current.stream?.getTracks().forEach(t => t.stop());
        await ctx.close();
        if (!alive()) return;
        const next = summarize({ noiseFrames, voiceFrames, loopback: detectLoopback(baseline, window) });
        if (changedDuringCheck(before, devices)) { setPhase("stale"); return; }
        const checkedAt = Date.now();
        stored.current = { v: 1, result: next, devices, checkedAt };
        try { sessionStorage.setItem(STORAGE_KEY, serializeCheck(next, devices, checkedAt)); } catch {}
        setResult(next); setPhase("done");
      } catch (error) {
        if (alive()) setPhase(requesting ? micErrorKind(error) : "error");
      } finally {
        if (alive()) { cleanup(); running.current = false; }
      }
    })();
  }
  return { phase, result, level, start };
}
